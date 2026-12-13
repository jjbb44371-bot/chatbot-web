# AGENTS.md — Working Rules for the AI Chatbot Project

> This file records the rules established by the project owner during
> development. Any agent (human or AI) modifying code in this directory
> **must follow these rules**. If a newer user request conflicts with
> this file, the newest request in the conversation takes precedence —
> and this file should be updated to stay in sync.

## 1. Project Context

- A full-stack AI chatbot lives in the `chatbot-web/` directory, together
  with its coding agent: the coding agent's core lives in the separate
  `coding-agent/` folder (agent loop/tools/security/services + its own
  `data/coding.db`) but runs **inside this single server process** — one
  unified page at `/` with a Chat/Code mode switch pinned at the top (both
  views in one document; `/code.html` is only a redirect stub to `/#code`),
  API `/api/coding/*`, shared account login. There is
  no second server or port to run for it; do not add one.
- Stack: **Node.js ≥ 22** with ES modules (`"type": "module"` in
  `package.json`; the legacy core code uses `import`/`export` with explicit
  `.js` extensions). The HTTP server layer is **Nest.js 11 +
  TypeScript** (`src/main.ts` bootstrap, `src/app.module.ts`, modules under
  `src/modules/`; compiled to `dist/` — gitignored — by `npm run build`;
  `scripts/prepare-dist.mjs` writes `dist/package.json` with
  `{"type":"commonjs"}` because the root package is ESM while Nest emits
  CommonJS). Route handlers extracted from the old monolith live in
  `src/handlers/*.js` and are delegated to by Nest controllers/services
  through `src/common/legacy-core.service.ts` (dynamic native `import()`;
  the TypeScript CommonJS output would otherwise turn it into `require()`
  of a `file://` URL, which fails for ESM). Static frontend in `public/`,
  SQLite
  via the built-in `node:sqlite`, and the **dotenv** library for `.env`
  configuration. External npm dependencies are intentionally minimal.
  Library-backed pieces (chosen per tool, mirroring what OpenCode's
  `@opencode/core` uses): `dotenv` everywhere; `@modelcontextprotocol/client`
  (Anthropic's official MCP SDK, **v2 split package**, pinned `^2.3.0` —
  versions 2.0.0–2.2.0 are banned because they leaked custom headers and
  request bodies on cross-origin redirects; the lockfile pins the exact
  tested tree) used ONLY for the MCP client in
  `coding-agent/src/services/mcp-client.js` (OAuth is implemented opt-in per
  server via `oauth: {clientId?, clientSecret?, scope?, redirectPort?}` in
  `mcp.json` — `FileOAuthProvider` in `mcp-oauth.js` persists client/token/
  PKCE state per issuer under `coding-agent/data/mcp-oauth/` (0600), the
  SDK handles discovery/dynamic registration/refresh, and a loopback
  callback listener completes `finishAuth`; servers without it keep static
  `env:` headers); plus small pure-JS libraries
  inside individual tools — `diff` (edit/patch previews), `picomatch`
  (glob/grep include patterns), `gray-matter` (skill/command frontmatter),
  `htmlparser2` (webfetch HTML→markdown), `pdfjs-dist` (PDF text, lazily
  imported), and `@lydell/node-pty` (real PTY when its native addon loads;
  falls back to util-linux `script` where FUSE blocks native addons). The
  agent loop, permission gate, and tool orchestration remain hand-written.
  **Model providers:** the catalog and provider list come from
  [models.dev](https://models.dev/api.json) (cached in memory); only
  providers whose API key env var is set on the server are offered.
  OpenAI-compatible providers (the vast majority in the catalog, plus
  hard-coded well-known compatible endpoints for OpenAI/Groq/Google/
  Mistral/xAI/etc.) go through one adapter in
  `coding-agent/src/services/providers.js`; Anthropic uses the native
  Messages API through the same adapter (tool calls, streaming, and
  images translated both ways). Model picks are encoded
  `provider/model`; bare legacy NVIDIA ids still resolve. Probing still
  verifies every candidate before it is listed.
- Project layout: `public/` = static frontend (the only part served
  to browsers), `src/` = backend (Nest entry `src/main.ts`; modules in
  `src/modules/`, extracted route handlers in `src/handlers/`, guardrails in
  `src/security/`, search/attachments in `src/services/`), `data/` =
  runtime SQLite + uploads (gitignored, never served). Put new backend
  code in the appropriate `src/` module instead of growing the entry
  file indefinitely.
- **Python is not used** in this project (fully replaced by Node.js).
- AI models are called via the NVIDIA NIM API
  (`https://integrate.api.nvidia.com/v1`, OpenAI-compatible Chat
  Completions, streamed over SSE).
- The project is **in the development phase and has not yet gone live**
  (no production deployment).

## 2. Startup Rules (CRITICAL)

- **Default: the server runs in development mode.** Whenever the server
  should be running and the user has not said otherwise, use
  `npm run dev` (`node scripts/dev.mjs` — compiles TypeScript once, then
  `tsc --watch` rebuilds on `.ts` changes and `node --watch dist/main.js`
  restarts the server on changes). "Default" means: if the user
  says nothing about how to run it, run `npm run dev`. `npm run start`
  runs the compiled server (`node dist/main.js`) — build first with
  `npm run build` after TypeScript changes.
- **Only when the user explicitly says "start"** (that keyword) should
  the server be run with `npm run start` instead. Never use
  `npm run start` as the default during development; it is reserved
  for the eventual production deployment.
- Never run `dev` and `start` at the same time (they share port 8080).
  Stop the previous process first — note that killing npm can leave an
  orphaned child Node process (`node server.js`) still holding the
  port: kill that child too and verify the port is free before
  restarting.
- Verify code correctness with `npm run check` — this does not require
  running the server. A live test uses the default `npm run dev` server.
  `npm run test:unit` runs the full unit suite (381 tests) and
  `npm run test:integration` the mock-provider integration suite; CI
  (`.github/workflows/check.yml`) runs check + `npm run build` with dist
  artifact assertions + both suites + a post-build boot smoke test.

## 3. Mandatory Message Flow (Do Not Break)

Every message **must** go through exactly one path:

```
Browser → Node.js server (POST /api/chat/stream) → NVIDIA model → SSE streamed back to the browser
```

- The browser **never** calls NVIDIA directly, never contains an API
  key, has no personal-key input field, and has no "direct" or local
  "demo" mode.
- Only the server may call NVIDIA, using the server-side configured key.
- During streaming, the server persists both the user's message and the
  assistant's reply to SQLite (`sessions`, `messages`, `attachments`,
  `settings` tables in `chatbot.db`).
- **Web-search agent loop (account-only):** when enabled by a signed-in
  user, the server offers the model two tools — `web_search` and
  `web_fetch`; the model decides whether to call them, the server
  executes them, feeds the results back, and loops up to 3 tool rounds
  before answering. Search providers are layered fallbacks: Tavily
  (keyless mode without `TAVILY_API_KEY`, Bearer auth with one),
  DuckDuckGo Lite, then Wikipedia. `web_fetch` reads one URL with
  SSRF guards (private/internal addresses blocked, also after
  redirects), a 2MB cap, and a 25s timeout.
  Guests' `webSearch` requests are ignored server-side. Models that
  reject the `tools` parameter fall back to normal streaming.

## 4. API Keys & Secrets

- The key lives only on the server: the `NVIDIA_API_KEY` environment
  variable in the `.env` file at the project root (next to
  `package.json`), loaded at startup by
  the **dotenv** library (`dotenv.config()`).
- **Never** read out, print, log, commit, or transmit the key anywhere.
  Never ask the user to send a key through chat.
- The real `.env` (already in `.gitignore`) contains the secret;
  `.env.example` is only a template. `data/`, `node_modules/`, and
  `chatbot.db*` are also gitignored.
- **System prompts are server-side only — never expose them to the
  browser** (not in the UI, not in served JS, not in API responses).
  Owner-confirmed reason: if attackers can read the exact system-prompt
  wording, they can craft targeted prompt-injection/jailbreak prompts
  designed to bypass the guardrails written into it, rendering those
  protections far less effective. The browser sends only the style key
  (`friendly`/`professional`/`direct`/`custom`); the server resolves
  the actual prompt and temperature. Hiding the prompt is one layer of
  defense — it does not replace server-side validation and limits.
- **Prompt hierarchy:** server-side guardrails are the root layer and
  always take precedence. Style presets only set tone. The custom-level
  user instruction is appended last, is subordinate to the guardrails,
  and is length-capped (1,000 chars) and content-screened on the server
  (adult/violent/illegal/jailbreak phrasing is rejected) — end users can
  never edit the root prompt.
- Guardrail/prompt wording is original to this project. Public leaked
  system-prompt collections (e.g. `asgeirtj/system_prompts_leaks`) may
  be read for structure and technique reference only — never copy their
  text verbatim into this codebase.
- **Accounts (optional for chatting, required for persistence):**
  registration needs only a username + password (no email). Guests can
  chat normally, but guest conversations are ephemeral — never stored
  server-side, attachments are processed in memory only, and settings
  are kept only in the browser. Account-only features: saved chat
  history, server-synced settings, and stored attachment files.
  Sessions and settings are strictly per-user; never expose one user's
  data to another. Username/password validity rules (username 3–32
  chars of `[A-Za-z0-9_.-]`; password 8–128 chars, not equal to the
  username) are enforced **on both client and server** — the server is
  the source of truth, so calling the API directly cannot bypass them.
  Passwords are hashed with scrypt; auth uses bearer tokens. Hardening:
  login is locked for 15 minutes after 5 failures within 10 minutes
  (per username+IP, attempts persisted in `auth_login_attempts`, dummy
  scrypt compare for unknown usernames); tokens are 32 random bytes with
  30-day expiry but **only their SHA-256 hash is stored** (legacy plaintext
  tokens are upgraded on first use), capped at 10 active sessions per user
  with last-used tracking; `GET /api/auth/tokens`, `DELETE
  /api/auth/tokens/:id`, `POST /api/auth/logout-all`, and
  `POST /api/auth/change-password` (revokes other sessions) manage the
  lifecycle; a global Nest rate-limit guard throttles sensitive endpoints
  (login/register, model probing, chat/coding streams, shell, btw/compact,
  OAuth start) with `429 rate_limited`.
  Deep-thinking mode is account-only: the server ignores guests'
  `deepThink` requests, while authenticated users get a larger token
  budget, a deep-reasoning instruction appended after the guardrails,
  and streamed reasoning shown collapsed above the reply.
- Technical/administrative details (`.env` files, how to obtain a key,
  which command to run, …) belong in the README and server logs only —
  **never on the end-user UI**.

## 5. UI Rules (Agreed — Do Not Add Clutter)

Aim for a clean, familiar ChatGPT-like feel. No filler text.

- **No initial greeting message.** Opening the page shows an empty chat
  (only the suggested-prompt chips above the composer). Do not render a
  welcome bubble on first load, on new-chat, on clear, or when opening
  an empty saved session.
- **No "Server status" block**, no processing-flow diagram/steps, and no
  admin/API-key explanatory notes in the sidebar. The sidebar contains
  only: settings (reply style — three fixed presets plus a custom
  level; the system prompt itself is never displayed), clear/export actions,
  and the saved-session list.
- **The model picker lives in the composer toolbar**, beside the "+"
  attach button (Claude-style boxed composer: text area on top, toolbar
  below with attach, model picker, and send on the right) — always
  visible without opening the menu. It is a custom dropdown menu (not
  the browser-native select popup, which renders as an unstyled OS
  list): a button showing the current model name, opening an upward
  panel with a ✓ on the selected model. The "refresh model list" (↻)
  button sits next to it in the same toolbar.
- The only text under the composer is:
  **"Trí tuệ nhân tạo có thể sai, vui lòng kiểm tra lại."**
  (Vietnamese UI copy — keep it exactly; do not add other hint paragraphs.)
- The entire UI is in Vietnamese and must remain responsive on phones.

## 6. Error Reporting (ChatGPT-Style)

- Error messages shown in chat must be **short and friendly**, written
  for end users. Examples:
  - Model unavailable: "Rất tiếc, model hiện không khả dụng. Bạn hãy
    chọn một model khác rồi thử lại."
  - Generic failure: "Đã xảy ra lỗi khi tạo phản hồi. Vui lòng thử lại
    sau ít phút."
  - Busy system: "Hệ thống đang bận. Vui lòng thử lại sau ít phút."
  - Connection lost: "Không kết nối được máy chủ. Vui lòng kiểm tra lại
    đường truyền rồi thử lại."
- **Never** surface to the UI: HTTP status codes, `Function '…' Not
  found for account '…'`, account/session IDs, raw upstream JSON, or
  administrative instructions (editing `.env`, which command to run, …).
  Technical details belong in server logs / API responses only.
- Every error bubble carries a **"Thử lại" (Retry)** button that
  re-sends the exact message and attachments that just failed.
- Internal error classification (404/410, 422 image rejection, 429,
  503, network errors) is used only to pick the right friendly wording
  — never printed verbatim.

## 7. Image & Document Attachments

- A **"+" button** sits left of the composer (paste with Ctrl+V and
  drag-and-drop are also supported): max 5 files, max 10MB per file.
- Images: downscaled to at most 1568px in the browser, sent as
  `image_url` parts; requires a vision-capable model. Text documents
  (.txt/.md/.csv/.json/code…) are read as text in the browser (max
  60,000 chars per file) and included in the prompt context. PDFs: the
  original file is uploaded to the server, which extracts the text
  layer and injects it into the context.
- The server stores originals in `data/uploads/` (UUID filenames) with
  metadata in the `attachments` table. Deleting a session also deletes
  its files from disk. `data/` is never served statically over HTTP.
- Reply length limit: `max_tokens = 4096` (1024 gets consumed by
  reasoning models' thinking tokens and truncates answers mid-sentence).

## 8. Model Selection

- Default: `minimaxai/minimax-m3.1-flash` (verified working with the
  current key). Verified vision-capable models:
  `minimaxai/minimax-m3.1-flash`,
  `nvidia/nemotron-3.5-super-vl-120b-a12b`, and
  `thinkingmachines/inkling-2-small`.
- NVIDIA **frequently retires models** (HTTP 410) and **some models
  return 404 per account/key** even though they appear in the public
  catalog — never assume a catalog model is callable. Use the refresh
  button (`GET /api/models`) to fetch the current list instead of
  hard-coding assumptions.
- When adding models to the dropdown, keep display labels short (they
  must fit the chat header on phones) with a brief qualifier where
  useful (default / vision / code).
- Model-list integrity: the server probes every catalog candidate with
  a tiny completion; only models that respond successfully are listed
  for users (cached 24h in the DB `model_health` key, refreshed via
  authenticated `POST /api/models/probe`). Broken, retired, or
  non-responding models are excluded — users should never have to
  gamble on a dead model.
- **No custom model entry.** Users may only pick from the predefined,
  server-verified model list — there is no free-text model field. The
  server enforces this independently of the client: any model name
  outside the verified working list is rejected (`400
  model_not_allowed`) on both the chat and settings APIs, so calling
  the API directly cannot bypass it.

## 9. Environment & Dependencies

- The server binds to `127.0.0.1:8080` by default.
- This runs on Android (FUSE-backed SD card storage): a direct
  `npm install` into the project can fail when npm tries to create the
  `.bin` symlink. Established workaround: install the package in a temp
  directory, then copy `node_modules/` into the project
  (`node_modules/dotenv` is already present in the project).
- Every code change must pass `npm run check`.

## 10. Working Style with the User

- **Match the user's language.** If the user writes in English, reply
  entirely in English; if they write in Vietnamese, reply entirely in
  Vietnamese. Never mix languages within a single reply (proper nouns,
  identifiers, file paths, commands, and code are exempt). Reply
  concisely and directly; no filler and no unsolicited extra content.
- Implement exactly what is asked. When the user says "remove X",
  remove X entirely — markup, styles, and related JS — leaving no
  remnants behind.
- **Interactive question tool — opt-in only.** Use the native interactive
  question/picker tool ONLY when the user explicitly asks for it in the
  current message (e.g. says "công cụ tương tác"). In all other cases,
  reply in plain text (state assumptions briefly and proceed; ask any
  clarifying question as normal prose, never as picker options).
- Running the server: default to `npm run dev`; use `npm run start`
  only when the user explicitly says "start" — see Section 2. Never
  deploy to production on your own.
- **AGENTS.md is versioned and must be pushed.** This file is tracked in
  git: whenever it is edited, commit it and push it together with the
  related change. Never add AGENTS.md to `.gitignore` and never remove
  it from the repository.

## 11. Coding Agent Rules (merged — this section previously lived in `coding-agent/AGENTS.md`)

- **Scope:** the coding agent lives in its own folder `chatbot-web/coding-agent/`
  (its own source and its own database under `data/`), but runs inside the
  chatbot server process on port 8080 (the Code view lives in the unified
  page at `/` — `#codeView` section in `public/index.html`, toggled by
  `public/view-toggle.js`; its styles are scoped under `#codeView` in
  `tailwind-code.input.css` and colliding globals/IDs on the code side are
  prefixed — `codeEl(`, `codeSessionList`, `setCodeStatus`, etc.; the Nest server in `src/main.ts` loads the coding-agent core
  and mounts the `/api/coding/*` routes via `CodingModule`). It is entered from the **Code** item in the
  chatbot settings and shares the **same account** as the chatbot (same
  origin, so the login session in localStorage is shared; the single server
  process authenticates via the chatbot `auth_tokens`/`users` tables). The
  agent loop, permission gate, and tool execution are hand-written code in
  this folder — no off-the-shelf agent framework.
- **How the agent works:** a hand-written ReAct loop (model → tool call →
  permission check → execute → observe → repeat), capped at 20 model
  rounds, with identical-call loop detection (doom loop) and one forced
  final-answer round when rounds run out.
- **Tools:** `read` (file/directory/image/PDF), `glob`, `grep`, `edit`,
  `write`, `patch`, `shell` (plus background jobs via
  `shell_status`/`shell_kill`), `websearch`, `webfetch`, `question`,
  `subagent`, `skill`, `execute`, `browser_*`, `worktree_*`, and the MCP
  tools declared in `mcp.json` (stdio or Streamable HTTP transport). All of
  them pass through the permission gate in
  `coding-agent/src/agent/permissions.js`; `generate_image` is deliberately
  not implemented. Background jobs persist their records (command, output,
  status) in `coding.db`: after a server restart a job that was running is
  reported as `interrupted` (its child process is gone — the record is
  recovered, execution is not resumed). The browser tools have a visual
  handover panel on the Code page (live screenshot polling, click/type/key/
  scroll injection on the agent's own page via CDP, text snapshot for h5i):
  control is exclusive per page, sensitive password/OTP inputs detected in
  a snapshot auto-hand over control to the user, and while the user holds
  control `browser_act` refuses with instructions to wait; typed secrets
  are never echoed into results or logs.
- **Goals (`/goal`):** a goal may declare checklist criteria (`- [ ] ...`
  lines), independent verify commands (`kiểm tra: <cmd>` lines or backticked
  `npm/node/git/...` commands, max 3), and bounds
  `[maxAttempts=N, maxMinutes=M]` (defaults 3 / 30 min, caps 10 / 240).
  After each attempt the loop runs those commands itself in the workspace
  and a reviewer model judges per criterion; a failing verify command
  overrides any "done" claim. Retries feed back the missing criteria,
  failed commands, and an instruction to analyse the root cause first, and
  stop at the attempt/time budget. Every review persists a `goal_marker`
  checkpoint (progress, criteria states, verify results, attempt count,
  deadline, completion time) — the marker stream is also the goal history
  and restores the dashboard (chip in the chat head + `/goal status`) after
  reload. `/goal pause` aborts the running stream before persisting;
  `/goal resume` (when idle) re-sends the last task with the restored goal;
  setting a new goal while streaming aborts the current run first, then
  saves, then sends — never save-without-send. `/team` (alias
  `/agent-team`) runs a Claude-Code-style agent team for the session: the
  lead creates tasks with dependencies on the shared board
  (`team_task_create`), spawns named teammates via `subagent`
  (`team_task_claim` is exclusive and dependency-gated, `team_send_message`
  / `team_read_inbox` are the mailbox — every member can message any other
  by name, `team_task_update` reports completion), each teammate receives
  the board snapshot at spawn and auto-notifies the lead on idle; board and
  mailbox persist in `coding.db` (`team_tasks`/`team_messages`, visible via
  `GET /api/coding/sessions/:id/team` and `/team status`). As in Claude
  Code, the lead decides team size and the number of waves from the task
  itself: there is no fixed cap on teammates, batch size, or waves. A
  `subagent` batch may carry any number of tasks (default 20 run at once,
  the rest queue; `CHATBOT_MAX_CONCURRENT_SUBAGENTS` overrides); after a
  wave the lead checks the board and spawns the next wave until every task
  is done, while the harness reminds it (bounded by
  `CHATBOT_TEAM_MAX_NUDGES`, default 12) if it tries to end with open
  tasks. Subagents may nest up to 3 levels by default
  (`CHATBOT_MAX_SUBAGENT_SPAWN_DEPTH`, `1` disables nesting); team members
  cannot spawn further teammates (one team per session, no nested teams).
  Known deviation from Claude Code: teammates here are synchronous child
  runs inside the lead's turn (no independent long-lived sessions,
  idle-wake loops, plan approval or shutdown handshake, and no direct
  user-to-teammate chat yet). The lead
  synthesises and creates the whole project itself in the current workspace
  (new subfolder when needed), verifies it, and reports structure,
  per-member contributions and evidence — the project description is also
  set as the run goal.
- **Plugins (user-installable):** a plugin is a directory with
  `plugin.json` + an entry module exporting `tools` (name → async fn) and
  optional harness `hooks`. Discovery (`coding-agent/src/services/plugins.js`):
  server plugins under `coding-agent/data/plugins/<name>/` (on by default)
  and workspace plugins under `<workspace>/.chatbot-plugins/<name>/`
  (require `"enabled": true`). Manifest `tools` declarations become agent
  tool definitions; plugin tools pass the permission gate like untrusted
  MCP tools unless the manifest sets `"trusted": true`. Install/remove/
  toggle server plugins via `POST /api/coding/plugins/install`,
  `DELETE /api/coding/plugins/:name`,
  `POST /api/coding/plugins/:name/toggle` (auth-guarded, throttled, name/
  path/size validated: slug names, contained paths, ≤50 files, ≤2MB total);
  list with `GET /api/coding/plugins?workspace=...` or the `/plugins`
  slash command. Plugin code runs in-process with server privileges — only
  install trusted plugins.
- **Permissions — the user's three modes:** (1) *Ask first* — every file
  edit/command stops for per-action approval; (2) *Auto with blocks* —
  automatic inside the workspace plus a check-command allowlist, anything
  unfamiliar or destructive asks first, system-destroying commands are
  hard-denied; (3) *Accept all* — fully automatic (including deletes inside
  the workspace) with a danger warning on the UI, still hard-denying
  system/root-destroying commands.
- **Hard limits no mode can break:** never WRITE outside the chosen
  workspace (blocks `../` and symlink escapes), never read/write secret
  files (`.env…`), never reveal the system prompt. Reads *outside* the
  workspace go through the approval gate instead: ask/auto show an
  approve/deny card, accept-all reads without asking. Every file edit is
  previewed as a diff first; a denial writes nothing. `shell` runs under a
  real PTY by default (via util-linux `script`, ANSI-stripped output;
  `pty:false` falls back to pipes) with its
  cwd inside the workspace, a configurable timeout (600s cap), and capped
  output; background jobs carry a jobId scoped to the owning account.
- **Running & checking:** never start a second process/server for this
  folder; default to `npm run dev` in the parent `chatbot-web/` folder
  (only `npm run start` when the owner says "start" — see Section 2);
  syntax-check with `npm run check` (already includes `coding-agent/src/`
  and `public/code.js`). The sample workspace at
  `coding-agent/workspace/sample-app/` (with a deliberately failing test)
  is for exercising the agent; do not modify its files outside the scope of
  a test task.

## 12. HEMRSS Layer (Hermes-Style AI Coding Agent Runtime)

**HEMRSS** is the owner's name for the new top orchestration layer,
modeled on **Hermes Agent** (Nous Research's AI coding agent). It is a
long-running agent runtime that sits *above* the existing coding loop:
entry points (today the web UI over SSE; later possibly CLI/gateway/ACP
surfaces) talk only to HEMRSS, and HEMRSS owns session routing, per-surface
toolset selection, prompt assembly tiers, provider resolution, memory
snapshots, skill injection, subagent delegation, cron ticking, and
approval callbacks — while the loop, tools, and permissions underneath stay
as described in Section 11.

How Hermes' architecture maps onto what this project already has:

| Hermes subsystem | Our equivalent today | Gap |
|---|---|---|
| `AIAgent` conversation loop (one loop for every entry point) | `coding-agent/src/agent/loop.js` ReAct loop | No shared entry-point abstraction yet (web only) |
| Prompt builder tiers (stable → context → volatile), cache-stable system prompt | Server-side guardrails + workspace context assembled per turn | No frozen snapshot tiers; mid-conversation mutations must ride user/tool messages, never rewrite the base system prompt |
| Provider resolution (`runtime_provider`, models.dev registry) | `providers.js` + `selectAutoModel` (models.dev, auto routing) | OAuth flows deferred (Section 9 note) |
| Tool registry + toolsets per platform | `toolsForProfile` per profile + permission modes | No self-registering registry; add one only if tool count keeps growing |
| Terminal backends (local/Docker/SSH/Modal/Daytona/Vercel) | Local PTY shell (`script` / node-pty) in the workspace jail | Only the local backend exists — by design on this phone |
| Browser backends (5) | Multi-engine browser (Chrome/Lightpanda/Obscura/h5i) | — |
| Session storage (SQLite + FTS5) | `coding.db` event timeline | No FTS5 search yet |
| Persistent memory (`MEMORY.md`/`USER.md`, memory providers) | — | **Missing**: curated long-term memory is the main thing to build next in this layer |
| Skills (Agent Skills standard, progressive disclosure) | `skills.js` + MCP skills extension | — |
| Cron (agent tasks, own session, skill attachment, delivery) | `/schedule` in-process scheduler | Delivery is in-session only (no external platforms) |
| `delegate_task` subagents (isolated context, restricted toolsets, depth 1) | `subagent` tool (nesting to 3 levels, profile rank gate, optional model pick, batched parallel runs) | — |
| Messaging gateway (21+ platforms, pairing/allowlist) | — | **Missing**: web UI is the only surface today |
| Checkpoints / rollback | Undo snapshots per session (`/undo` `/redo`) | Per-turn snapshots, not whole-tree checkpoints |
| `execute_code` sandbox | `execute` tool (child-process bridge) | — |

Design principles inherited from Hermes that bind this layer: the system
prompt stays byte-stable for the life of a conversation (only compression
and explicit user actions may change context); every tool call is
observable to the user as it happens; work is interruptible (stop button,
approval timeouts); the core stays platform-agnostic — surface differences
live at the entry points, not in the loop; optional subsystems attach
through registries, never hard dependencies; each session/profile is
isolated in its own storage slice.

### Agent harness (`coding-agent/src/agent/harness/`)

The harness is everything around the model: Agentic Harness = loop +
tool execution, context, approvals, narration, and extension hooks.
Its modules are `tool-executor.js` (the `execute` Code Mode bridge),
`pending.js` (approval/question queues), `narration.js`,
`context-manager.js` (token estimate + history trim), and `hooks.js`.
The loop (`agent/loop.js`) imports the harness; the old paths
`agent/narration.js`, `agent/pending.js`, and `agent/context-meter.js`
remain as re-export shims. Hooks wrap every direct tool call in the loop:
`preTool` may block a call (string/`false`/`{block}`), `postTool` may
replace its result/status. Hooks load only from server-side code —
`registerHook()` in-process or `data/harness-hooks/*.js` next to
`coding-agent/` (git-excluded, owner-placed; override with
`HARNESS_HOOKS_DIR`) — never from a workspace, since hooks run with
server-process privileges. A throwing hook is logged and skipped
(fail-open); only an explicit block stops a call. Inner `tools.*` calls
made from inside an `execute` snippet still go through the permission
gate in `tool-executor.js` but do not pass through these hooks.

Roadmap for this layer, in order: (1) memory files (`MEMORY.md`/`USER.md`
snapshots injected per session, written by the agent itself under the same
workspace/permission rules); (2) FTS5 search over past coding sessions;
(3) additional entry points (CLI/API) reusing the same runtime. Parallel
subagent execution is done (batched `tasks`, default 20 at once, nesting
to 3 levels). Nothing in this layer may weaken Section 11's
hard limits: secrets stay server-side, writes stay jailed, approvals stay
mandatory where they are today.

## 13. Nest.js Server Layer

The former hand-written `node:http` monolith (`src/server.js`, deleted) is
now a **Nest.js 11 + TypeScript** application on the Express adapter:

- `src/main.ts` — bootstrap: dotenv first (before any legacy core module
  loads), `bodyParser: false` (handlers read the raw request stream
  themselves via `readBody`/`readJson` with their own size caps of up to
  30 MB for attachments; Express's default parser would consume the stream
  and stop at 100 KB), CORS/OPTIONS identical to the old router, global
  `LegacyExceptionFilter` (keeps the `{detail, code?}` error shape), and
  startup jobs via `BootstrapService` (schedule timer + skill-source
  refresh, moved from the old file's tail).
- Modules: `AuthModule` (`/api/auth/*`), `ChatModule` (health, settings,
  models, chat sessions, `/api/chat/stream` SSE), `CodingModule`
  (`/api/coding/*` incl. the unguarded preview proxy
  `/api/coding/preview/:port{/*rest}` — Express 5/path-to-regexp v8
  syntax), and `StaticModule` (catch-all `/*splat` + root, serving `public/`
  through the extracted `serveStatic` and 404 JSON for everything else).
- Migration status: the **Auth** and **Chat settings/sessions** business
  logic now lives directly in Nest TypeScript services (`AuthService`
  includes login lockout/token lifecycle; `ChatService` covers health/
  settings/sessions) using the legacy DB/auth primitives — their old
  handler files are deleted. Still bridged through `LegacyCoreService`
  to verbatim-extracted handlers in `src/handlers/*.js`: the coding
  domain (`coding.js`), the chatbot SSE stream (`chat-stream.js`), and
  static file serving (`static-files.js`). `LegacyCoreService` restores
  `req.url = req.originalUrl` before delegating (Express strips the mount
  prefix from `req.url`; handlers and the preview proxy parse the full
  URL). `AuthGuard` validates the bearer token (hashed at rest) via the
  legacy auth module and runs before protected handlers (which still
  re-check, as before); the global `RateLimitGuard` (APP_GUARD) applies
  `@Throttle` metadata per route. SSE endpoints keep writing to the raw
  response exactly as before. The `execute` sandbox runner creates its
  `tools.*` wrappers inside the vm realm (host constructors unreachable)
  and the child spawns with `--disable-proto=delete`; shell/background
  children inherit only `PATH`.
- Toolchain on this phone: `typescript` is invoked as
  `node node_modules/typescript/bin/tsc` (the `.bin` symlinks cannot be
  created on FUSE storage); `npm run check` includes `tsc --noEmit`.
  Integration tests spawn `node dist/main.js` and rebuild automatically
  when TypeScript sources are newer than `dist/main.js`
  (`tests/integration/helpers/boot-server.mjs`).
