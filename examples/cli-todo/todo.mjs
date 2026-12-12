#!/usr/bin/env node
// CLI todo thuần Node: add / list / done / remove / clear-done / stats / search.
// Chạy: node todo.mjs add "Mua sữa" --priority high
//       node todo.mjs list --pending
// File dữ liệu: biến môi trường TODO_FILE hoặc tuỳ chọn --file, mặc định ./todos.json.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { TodoStore } from "./lib/store.mjs";
import { normalizeTitle, validatePriority, validateId } from "./lib/validate.mjs";
import { formatItem, formatList, formatStats, formatSearchHeader } from "./lib/format.mjs";
import { parseArgs } from "./lib/parse-args.mjs";
import { filterTodos, searchTodos, sortForDisplay } from "./lib/filter.mjs";

const HELP = `Cách dùng:
  node todo.mjs add "<tiêu đề>" [--priority low|medium|high]
  node todo.mjs list [--all|--done|--pending] [--priority <mức>] [--query <từ khoá>]
  node todo.mjs done <id>
  node todo.mjs remove <id>
  node todo.mjs clear-done
  node todo.mjs stats
  node todo.mjs search <từ khoá>
Tuỳ chọn chung:
  --file <đường-dẫn>   file JSON dữ liệu (mặc định: TODO_FILE hoặc ./todos.json)
  --help, -h           hiện hướng dẫn này`;

export function runCli(argv, io = { log: console.log, error: console.error }) {
  const { command, rest, options } = parseArgs(argv);
  if (options.help || !command) {
    io.log(HELP);
    return command ? 0 : 2;
  }

  const file = options.file || process.env.TODO_FILE || path.join(process.cwd(), "todos.json");
  const store = new TodoStore(file);

  switch (command) {
    case "add": {
      const title = normalizeTitle(rest.join(" "));
      const priority = validatePriority(options.priority ?? "medium");
      const item = store.add(title, { priority });
      io.log(`Đã thêm ${formatItem(item)}`);
      return 0;
    }
    case "list":
    case "ls": {
      const priority = options.priority ? validatePriority(options.priority) : null;
      const items = sortForDisplay(
        filterTodos(store.list(), { status: options.status, priority, query: options.query }),
      );
      io.log(formatList(items));
      return 0;
    }
    case "done":
    case "complete": {
      const item = store.complete(validateId(rest[0]));
      if (!item) throw new Error(`Không tìm thấy todo id=${rest[0]}.`);
      io.log(`Đã hoàn thành ${formatItem(item)}`);
      return 0;
    }
    case "remove":
    case "rm":
    case "delete": {
      const item = store.remove(validateId(rest[0]));
      if (!item) throw new Error(`Không tìm thấy todo id=${rest[0]}.`);
      io.log(`Đã xoá ${formatItem(item)}`);
      return 0;
    }
    case "clear-done": {
      const n = store.clearCompleted();
      io.log(`Đã xoá ${n} todo đã hoàn thành.`);
      return 0;
    }
    case "stats": {
      io.log(formatStats(store.stats()));
      return 0;
    }
    case "search": {
      const query = normalizeTitle(rest.join(" "));
      const items = searchTodos(store.list(), query);
      io.log(formatSearchHeader(query, items.length));
      if (items.length) io.log(formatList(sortForDisplay(items)));
      return 0;
    }
    default:
      throw new Error(`Lệnh không nhận dạng được: ${command}\n${HELP}`);
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  try {
    process.exitCode = runCli(process.argv.slice(2));
  } catch (err) {
    console.error(`Lỗi: ${err.message}`);
    process.exitCode = 1;
  }
}
