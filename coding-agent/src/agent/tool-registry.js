"use strict";
/* ===== Registry công cụ: MỘT chỗ khai báo cho toàn bộ công cụ của agent =====
   Mỗi công cụ khai báo một lần tại đây kèm siêu dữ liệu (toolset, chế độ
   áp dụng, chỉ-đọc hay không, có bị chặn ở subagent con hay không). Vòng lặp
   chỉ việc lấy danh sách theo hồ sơ (profile) + độ sâu + tình trạng backend
   khả dụng (kiểu check_fn của Hermes): công cụ trình duyệt bị ẩn khi máy
   không có nhân trình duyệt nào. */
import { WEB_SEARCH_TOOL, WEB_FETCH_TOOL } from "../services/search.js";
import * as browserSvc from "../services/browser.js";

/* Giới hạn subagent giống Claude Code, chỉnh được bằng biến môi trường:
   - CHATBOT_MAX_CONCURRENT_SUBAGENTS: số việc con chạy song song (mặc định 20).
   - CHATBOT_MAX_SUBAGENT_SPAWN_DEPTH: số tầng subagent lồng nhau dưới lượt
     chính (mặc định 3; đặt 1 để tắt lồng). */
function envPositiveInt(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}
export const MAX_CONCURRENT_SUBAGENTS = envPositiveInt("CHATBOT_MAX_CONCURRENT_SUBAGENTS", 20);
export const MAX_SUBAGENT_DEPTH = envPositiveInt("CHATBOT_MAX_SUBAGENT_SPAWN_DEPTH", 3);

const READ_TOOL = {
  type: "function",
  function: {
    name: "read",
    description: "Đọc một file trong workspace kèm số dòng, hoặc liệt kê một thư mục nếu path là thư mục. Dùng offset/limit để đọc từng trang khi file dài.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string" },
        offset: { type: "number", description: "Dòng bắt đầu (1-based)" },
        limit: { type: "number", description: "Số dòng tối đa (mặc định 2000)" },
      },
      required: ["path"],
    },
  },
};
const GLOB_TOOL = {
  type: "function",
  function: {
    name: "glob",
    description: "Tìm các đường dẫn file khớp mẫu glob (ví dụ **/*.ts) trong workspace, trả về danh sách đường dẫn tương đối.",
    parameters: {
      type: "object",
      properties: {
        pattern: { type: "string", description: "Mẫu glob, ví dụ **/*.test.ts" },
        path: { type: "string", description: "Thư mục con để tìm trong đó (mặc định gốc workspace)" },
        hidden: { type: "boolean", description: "Có gồm cả file/thư mục ẩn (bắt đầu bằng .) hay không" },
        limit: { type: "number", description: "Số kết quả tối đa (mặc định 100)" },
      },
      required: ["pattern"],
    },
  },
};
const GREP_TOOL = {
  type: "function",
  function: {
    name: "grep",
    description: "Tìm kiếm nội dung trong các file của workspace, trả về path:số dòng:nội dung.",
    parameters: {
      type: "object",
      properties: {
        pattern: { type: "string", description: "Mẫu regex, hoặc chuỗi nguyên văn nếu literal=true" },
        path: { type: "string", description: "Thư mục con cần tìm (mặc định toàn workspace)" },
        include: { type: "string", description: "Chỉ tìm trong file khớp mẫu glob này, ví dụ *.ts hoặc src/**/*.test.ts" },
        literal: { type: "boolean", description: "true = tìm chuỗi nguyên văn, không phải regex" },
        caseSensitive: { type: "boolean", description: "true = phân biệt hoa thường (mặc định không phân biệt)" },
        limit: { type: "number", description: "Số dòng kết quả tối đa (mặc định 100)" },
      },
      required: ["pattern"],
    },
  },
};
const READ_TOOLS = [READ_TOOL, GLOB_TOOL, GREP_TOOL];
const EDIT_TOOLS = [
  {
    type: "function",
    function: {
      name: "edit",
      description: "Thay thế một đoạn văn bản trong file bằng newText. Mặc định oldText phải khớp đúng một lần duy nhất; đặt replaceAll=true để thay mọi vị trí khớp. Phải đọc file trước để lấy đúng oldText.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string" },
          oldText: { type: "string" },
          newText: { type: "string" },
          replaceAll: { type: "boolean", description: "true = thay mọi vị trí khớp oldText" },
        },
        required: ["path", "oldText", "newText"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write",
      description: "Tạo file mới hoặc ghi đè toàn bộ file. Chỉ dùng khi cần tạo file mới hoặc thay toàn bộ nội dung ngắn.",
      parameters: {
        type: "object",
        properties: { path: { type: "string" }, content: { type: "string" } },
        required: ["path", "content"],
      },
    },
  },
];
const SHELL_TOOL = {
  type: "function",
  function: {
    name: "shell",
    description: "Chạy lệnh trong workspace: kiểm tra (test, lint, check, git diff...), xoá file/thư mục theo yêu cầu người dùng (rm trong workspace — sẽ qua cổng duyệt theo chế độ quyền). Không dùng lệnh shell để sửa nội dung file — sửa file chỉ qua edit/write. Với lệnh chạy lâu (vài giây trở lên) hoặc khi người dùng muốn xem tiến trình trực tiếp, đặt background=true để nhận jobId ngay rồi theo dõi bằng shell_status; lệnh ngắn thì chạy chờ như thường.",
    parameters: {
      type: "object",
      properties: {
        command: { type: "string", description: "Tên chương trình, ví dụ npm" },
        args: { type: "array", items: { type: "string" }, description: "Danh sách tham số, ví dụ [\"test\"]" },
        workdir: { type: "string", description: "Thư mục con trong workspace để chạy lệnh (mặc định gốc workspace)" },
        timeout: { type: "number", description: "Thời gian chờ tối đa theo mili giây (mặc định 120000, tối đa 600000)" },
        background: { type: "boolean", description: "true = chạy nền, trả jobId ngay; xem tiến trình bằng shell_status, dừng bằng shell_kill, gửi dữ liệu tương tác bằng shell_write" },
        pty: { type: "boolean", description: "true (mặc định) = chạy dưới PTY thật: chương trình thấy terminal thật (isatty, màu sắc, tương tác qua stdin); output được làm sạch mã ANSI. Đặt false để chạy qua pipe như trước" },
      },
      required: ["command"],
    },
  },
};

const QUESTION_TOOL = {
  type: "function",
  function: {
    name: "question",
    description: "Hỏi người dùng một câu khi bạn thật sự cần họ chọn hướng đi (ví dụ chọn giữa hai cách làm có đánh đổi khác nhau). Hỏi ngắn gọn, kèm tối đa 4 lựa chọn cụ thể trong options; người dùng cũng có thể gõ câu trả lời tự do. Đừng lạm dụng: chỉ hỏi khi thiếu thông tin quyết định sẽ làm sai hướng.",
    parameters: {
      type: "object",
      properties: {
        question: { type: "string", description: "Câu hỏi gửi cho người dùng" },
        options: { type: "array", items: { type: "string" }, description: "Các lựa chọn ngắn gọn cho người dùng bấm chọn (tối đa 4)" },
      },
      required: ["question"],
    },
  },
};
const PATCH_TOOL = {
  type: "function",
  function: {
    name: "patch",
    description: "Áp một bản vá nhiều file trong một lần gọi. Định dạng:\n*** Begin Patch\n*** Add File: <đường dẫn>\n+dòng mới\n*** Update File: <đường dẫn>\n@@\n dòng ngữ cảnh\n-dòng cũ\n+dòng mới\n*** Delete File: <đường dẫn>\n*** End Patch\nMỗi file vẫn phải nằm trong workspace; bản vá sẽ được duyệt một lần trước khi ghi.",
    parameters: {
      type: "object",
      properties: { patch: { type: "string", description: "Toàn bộ nội dung bản vá theo định dạng trên" } },
      required: ["patch"],
    },
  },
};

const SHELL_JOB_TOOLS = [
  {
    type: "function",
    function: {
      name: "shell_status",
      description: "Xem trạng thái và output mới nhất của một lệnh shell đang chạy nền (theo jobId đã nhận).",
      parameters: { type: "object", properties: { jobId: { type: "string" } }, required: ["jobId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "shell_kill",
      description: "Dừng một lệnh shell đang chạy nền (theo jobId). Chỉ dùng khi lệnh không còn cần thiết hoặc chạy quá lâu.",
      parameters: { type: "object", properties: { jobId: { type: "string" } }, required: ["jobId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "shell_write",
      description: "Gửi dữ liệu vào stdin của một tiến trình shell đang chạy nền (theo jobId) — dùng để trả lời các câu hỏi tương tác của chương trình chạy dưới PTY. Kèm dấu xuống dòng trong input nếu chương trình chờ một dòng nhập.",
      parameters: {
        type: "object",
        properties: {
          jobId: { type: "string" },
          input: { type: "string", description: "Dữ liệu gửi vào stdin của tiến trình" },
        },
        required: ["jobId", "input"],
      },
    },
  },
];
const SUBAGENT_TOOL = {
  type: "function",
  function: {
    name: "subagent",
    description: "Mở một lượt agent con độc lập để làm một nhiệm vụ con khép kín, rồi trả kết quả tóm tắt về cho bạn. profile gồm build (được sửa), plan (chỉ phân tích), explore (chỉ tìm/đọc) và không cao hơn chế độ hiện tại. Dùng cho việc tách biệt rõ ràng như lập bản đồ thư mục hay rà soát một phần code; đừng dùng cho việc nhỏ làm ngay được. Tự chọn model cho việc con khi cần năng lực khác hẳn (ví dụ phân tích ảnh cần model thị giác): truyền model=<id trong danh sách model khả dụng ở ngữ cảnh hệ thống>; bỏ trống thì subagent dùng cùng model với bạn. Subagent con không có công cụ memory và không có công cụ question (chỉ lượt chính mới được ghi bộ nhớ bền vững và hỏi người dùng); subagent con tự mở được subagent của nó tới độ sâu cho phép. Để chạy nhiều việc con độc lập cùng lúc, truyền tasks là mảng {profile, task, model?, name?} thay cho bộ ba profile/task/model đơn lẻ; số phần tử do bạn tự quyết theo khối lượng việc (không có giới hạn cứng; mặc định chạy song song tối đa 20 việc một lúc) và kết quả trả về theo từng phần tử.",
    parameters: {
      type: "object",
      properties: {
        profile: { type: "string", enum: ["build", "plan", "explore"], description: "Chế độ của subagent (chế độ đơn lẻ)" },
        name: { type: "string", description: "Tên thành viên trong agent team khi chạy /team — dùng để các thành viên nhắn tin cho nhau bằng team_send_message theo tên này" },
        task: { type: "string", description: "Mô tả nhiệm vụ con đầy đủ, tự chứa (subagent không thấy hội thoại này) (chế độ đơn lẻ)" },
        model: { type: "string", description: "Tuỳ chọn: id model cho subagent khi việc con cần model khác (ví dụ model thị giác để phân tích ảnh). Chỉ dùng id trong danh sách model khả dụng ở ngữ cảnh hệ thống." },
        tasks: {
          type: "array",
          description: "Tuỳ chọn: mảng nhiệm vụ con chạy song song, mỗi phần tử gồm profile, task, name và model tuỳ chọn. Số phần tử do bạn quyết theo khối lượng việc; mặc định tối đa 20 việc chạy song song một lúc, phần dư tự xếp hàng. Khi tasks hợp lệ (mảng không rỗng), bỏ qua profile/task/model đơn lẻ.",
          items: {
            type: "object",
            properties: {
              profile: { type: "string", enum: ["build", "plan", "explore"], description: "Chế độ của subagent con" },
              name: { type: "string", description: "Tên thành viên trong agent team (khi chạy /team) để nhắn tin trực tiếp theo tên" },
              task: { type: "string", description: "Mô tả nhiệm vụ con đầy đủ, tự chứa (subagent không thấy hội thoại này)" },
              model: { type: "string", description: "Tuỳ chọn: id model cho phần tử này khi cần model khác. Chỉ dùng id trong danh sách model khả dụng ở ngữ cảnh hệ thống." },
            },
            required: ["profile", "task"],
          },
        },
      },
    },
  },
};
const SKILL_TOOL = {
  type: "function",
  function: {
    name: "skill",
    description: "Nạp toàn bộ hướng dẫn của một skill theo id (danh sách skill có trong ngữ cảnh workspace). Dùng khi nhiệm vụ khớp với mô tả của skill. Id có thể là skill MCP dạng <server>:<skill>; với skill MCP có thể truyền thêm ref là đường dẫn file đi kèm để đọc file đó.",
    parameters: { type: "object", properties: { id: { type: "string", description: "Id của skill, ví dụ viet-hoa-code hoặc team:demo-skill" }, ref: { type: "string", description: "Chỉ cho skill MCP: đường dẫn file đi kèm cần đọc, ví dụ references/guide.md" } }, required: ["id"] },
  },
};
const MEMORY_TOOL = {
  type: "function",
  function: {
    name: "memory",
    description: "Bộ nhớ bền vững: tự ghi nhớ hoặc đọc lại những điều bền vững về dự án và người dùng để các phiên sau dùng lại (quy ước, sở thích, quyết định lâu dài, thông tin dự án ổn định). Chỉ ghi điều thật sự bền vững; không ghi log tạm thời, tiến độ ngắn hạn hay dữ liệu suy đoán. Dùng action=read để đọc bộ nhớ hiện tại trước khi quyết định ghi.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["add", "replace", "remove", "read"], description: "add = thêm mục mới; replace = thay đoạn khớp oldText bằng content; remove = xoá đoạn khớp oldText; read = đọc bộ nhớ hiện tại" },
        target: { type: "string", enum: ["memory", "user"], description: "memory = bộ nhớ về dự án (mặc định), user = bộ nhớ về người dùng" },
        content: { type: "string", description: "Nội dung cần ghi thêm (action=add) hoặc nội dung thay thế (action=replace)" },
        oldText: { type: "string", description: "Đoạn văn bản hiện có phải khớp chính xác để thay thế (action=replace) hoặc xoá (action=remove)" },
      },
      required: ["action"],
    },
  },
};

const WORKTREE_TOOLS = [
  {
    type: "function",
    function: {
      name: "worktree_create",
      description: "Tạo một git worktree mới tại .worktrees/<name> từ HEAD hiện tại của workspace (chỉ khi workspace là git repo). Dùng khi cần làm việc song song tách biệt.",
      parameters: { type: "object", properties: { name: { type: "string", description: "Tên ngắn gồm chữ/số/dấu . _ -, ví dụ tinh-chinh-login" } }, required: ["name"] },
    },
  },
  {
    type: "function",
    function: {
      name: "worktree_list",
      description: "Liệt kê các git worktree của workspace.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "worktree_remove",
      description: "Xoá một git worktree theo tên. Cần duyệt; đặt force=true khi chắc chắn muốn xoá kể cả khi còn thay đổi chưa commit.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          force: { type: "boolean", description: "true = xoá bắt buộc kể cả khi còn thay đổi chưa commit (chỉ chạy sau khi đã duyệt)" },
        },
        required: ["name"],
      },
    },
  },
];

const EXECUTE_TOOL = {
  type: "function",
  function: {
    name: "execute",
    description: "Chạy một đoạn JavaScript (thân hàm async) gọi các công cụ qua đối tượng tools: tools.read/glob/grep/edit/write/patch/shell/websearch/webfetch (mỗi hàm nhận object tham số giống công cụ tương ứng và trả về chuỗi kết quả). Dùng để chạy nhiều bước lặp/chọn lọc mà không nạp từng kết quả trung gian vào ngữ cảnh. Mẫu: const files = await tools.glob({pattern: '**/*.js'}); return files.split('\\n').length;  Không có require/process/fs/mạng trực tiếp; giá trị return là kết quả. Mọi lời gọi tools.* bên trong vẫn qua cổng quyền và duyệt như thường.",
    parameters: {
      type: "object",
      properties: {
        code: { type: "string", description: "Thân hàm async bằng JavaScript dùng đối tượng tools" },
        timeout: { type: "number", description: "Thời gian chờ tối đa theo mili giây (mặc định 120000, tối đa 300000)" },
      },
      required: ["code"],
    },
  },
};

const ALL_PROFILES = ["build", "plan", "explore"];
const BUILD_ONLY = ["build"];
const META_BY_NAME = {
  read: { toolsets: ["file"], profiles: ALL_PROFILES, readOnly: true },
  glob: { toolsets: ["file"], profiles: ALL_PROFILES, readOnly: true },
  grep: { toolsets: ["file"], profiles: ALL_PROFILES, readOnly: true },
  websearch: { toolsets: ["web"], profiles: ALL_PROFILES, readOnly: true },
  webfetch: { toolsets: ["web"], profiles: ALL_PROFILES, readOnly: true },
  question: { toolsets: ["interaction"], profiles: ALL_PROFILES, depthZeroOnly: true },
  skill: { toolsets: ["skills"], profiles: ALL_PROFILES, readOnly: true },
  memory: { toolsets: ["memory"], profiles: ALL_PROFILES, depthZeroOnly: true },
  subagent: { toolsets: ["delegation"], profiles: ALL_PROFILES, depthLimited: true },
  edit: { toolsets: ["file"], profiles: BUILD_ONLY },
  write: { toolsets: ["file"], profiles: BUILD_ONLY },
  patch: { toolsets: ["file"], profiles: BUILD_ONLY },
  shell: { toolsets: ["shell"], profiles: BUILD_ONLY },
  shell_status: { toolsets: ["shell"], profiles: BUILD_ONLY, readOnly: true },
  shell_kill: { toolsets: ["shell"], profiles: BUILD_ONLY },
  shell_write: { toolsets: ["shell"], profiles: BUILD_ONLY },
  worktree_create: { toolsets: ["worktree"], profiles: BUILD_ONLY },
  worktree_list: { toolsets: ["worktree"], profiles: BUILD_ONLY, readOnly: true },
  worktree_remove: { toolsets: ["worktree"], profiles: BUILD_ONLY },
  execute: { toolsets: ["code"], profiles: BUILD_ONLY },
};

const ALL_TOOL_DEFS = [
  ...READ_TOOLS, WEB_SEARCH_TOOL, WEB_FETCH_TOOL, QUESTION_TOOL, SKILL_TOOL, MEMORY_TOOL,
  ...browserSvc.BROWSER_TOOLS, SUBAGENT_TOOL,
  ...EDIT_TOOLS, SHELL_TOOL, PATCH_TOOL, ...SHELL_JOB_TOOLS, ...WORKTREE_TOOLS, EXECUTE_TOOL,
];

export const TOOL_REGISTRY = new Map(
  ALL_TOOL_DEFS.map((def) => {
    const name = def.function.name;
    const meta = META_BY_NAME[name] || (name.startsWith("browser_")
      ? { toolsets: ["browser"], profiles: ALL_PROFILES, readOnly: name === "browser_snapshot" }
      : { toolsets: ["misc"], profiles: ALL_PROFILES });
    return [name, { name, def, ...meta }];
  }),
);

export function isReadOnlyTool(name) {
  return TOOL_REGISTRY.get(name)?.readOnly === true;
}

/* Hồ sơ build/plan/explore + độ sâu lồng (subagent con không có `question`/
   `memory`, nhưng tự lồng tiếp tới CHATBOT_MAX_SUBAGENT_SPAWN_DEPTH) + cổng
   khả dụng trình duyệt. */
/* Công cụ điều phối agent team (chỉ gắn khi phiên chạy /team): bảng việc
   chung có khóa nhận việc + hộp thư giữa các thành viên. */
export const TEAM_TOOLS = [
  {
    type: "function",
    function: {
      name: "team_task_create",
      description: "Tạo một nhiệm vụ trên bảng việc chung của team (lead thường dùng). Có thể đặt assignee (tên thành viên) và dependsOn (id nhiệm vụ phải hoàn thành trước). Trả về nhiệm vụ kèm id để tham chiếu sau.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Tên ngắn gọn của nhiệm vụ" },
          detail: { type: "string", description: "Mô tả chi tiết, tiêu chí xong" },
          assignee: { type: "string", description: "Tên thành viên được giao (tùy chọn)" },
          dependsOn: { type: "string", description: "Tuỳ chọn: id các nhiệm vụ phải hoàn thành trước, gửi dạng chuỗi — một id như \"54\" hoặc nhiều id dạng mảng JSON như \"[54, 55]\"." },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "team_task_list",
      description: "Xem bảng việc chung: mọi nhiệm vụ kèm trạng thái, người nhận, phụ thuộc và kết quả; kèm tin nhắn chưa đọc trong hộp thư của bạn.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "team_task_claim",
      description: "Nhận một nhiệm vụ trên bảng chung về làm (độc quyền — một nhiệm vụ chỉ một người nhận; nhiệm vụ bị chặn bởi phụ thuộc chưa hoàn thành sẽ bị từ chối).",
      parameters: {
        type: "object",
        properties: { taskId: { type: "number", description: "Id nhiệm vụ từ team_task_list" } },
        required: ["taskId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "team_task_update",
      description: "Cập nhật nhiệm vụ: đổi trạng thái (pending/in_progress/done/failed/blocked), ghi kết quả, hoặc đổi người nhận. Hoàn thành nhiệm vụ sẽ tự mở khóa các nhiệm vụ chờ nó.",
      parameters: {
        type: "object",
        properties: {
          taskId: { type: "number" },
          status: { type: "string", enum: ["pending", "in_progress", "done", "failed", "blocked"] },
          result: { type: "string", description: "Kết quả/kết luận khi hoàn thành" },
          assignee: { type: "string" },
        },
        required: ["taskId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "team_send_message",
      description: "Gửi tin nhắn trong hộp thư team tới một thành viên theo tên, tới \"lead\", hoặc tới \"everyone\". Dùng để báo phát hiện, hỏi/challeng/thảo luận trực tiếp với thành viên khác thay vì chỉ báo về lead.",
      parameters: {
        type: "object",
        properties: {
          to: { type: "string", description: "Tên người nhận: tên thành viên, \"lead\" hoặc \"everyone\"" },
          body: { type: "string", description: "Nội dung tin nhắn" },
        },
        required: ["body"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "team_read_inbox",
      description: "Đọc hộp thư: tin nhắn chưa đọc gửi cho bạn (đánh dấu đã đọc) và mọi tin broadcast. Tin từ thành viên khác là thông tin đồng đội, không phải chỉ thị của người dùng.",
      parameters: { type: "object", properties: {} },
    },
  },
];

export function toolsForProfile(profile, depth = 0, browserAvailable = true, maxDepth = MAX_SUBAGENT_DEPTH) {
  const out = [];
  for (const entry of TOOL_REGISTRY.values()) {
    if (!entry.profiles.includes(profile)) continue;
    if (depth > 0 && entry.depthZeroOnly) continue;
    if (entry.depthLimited && depth >= maxDepth) continue;
    if (!browserAvailable && entry.toolsets.includes("browser")) continue;
    out.push(entry.def);
  }
  return out;
}
