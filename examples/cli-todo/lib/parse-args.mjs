// Phân tích đối số dòng lệnh cho CLI todo (không dependency).

const VALUE_OPTIONS = new Set(["--priority", "-p", "--file", "-f", "--query", "-q"]);
const FLAG_OPTIONS = new Set(["--all", "-a", "--done", "--pending", "--help", "-h"]);

export function parseArgs(argv = []) {
  const positional = [];
  const options = { priority: null, file: null, query: null, status: "all", help: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--") && arg.includes("=")) {
      const [name, value] = arg.split(/=(.*)/s).filter((_, idx) => idx < 2);
      applyOption(name, value);
      continue;
    }
    if (VALUE_OPTIONS.has(arg)) {
      const next = argv[i + 1];
      if (next === undefined || (next.startsWith("-") && VALUE_OPTIONS.has(next))) {
        throw new Error(`Thiếu giá trị cho tuỳ chọn ${arg}.`);
      }
      applyOption(arg, next);
      i++;
      continue;
    }
    if (FLAG_OPTIONS.has(arg)) {
      applyFlag(arg);
      continue;
    }
    if (arg.startsWith("-") && arg.length > 1) {
      throw new Error(`Tuỳ chọn không nhận dạng được: ${arg}`);
    }
    positional.push(arg);
  }

  function applyOption(name, value) {
    if (name === "--priority" || name === "-p") options.priority = value;
    else if (name === "--file" || name === "-f") options.file = value;
    else if (name === "--query" || name === "-q") options.query = value;
    else throw new Error(`Tuỳ chọn không nhận dạng được: ${name}`);
  }

  function applyFlag(name) {
    if (name === "--all" || name === "-a") options.status = "all";
    else if (name === "--done") options.status = "done";
    else if (name === "--pending") options.status = "pending";
    else if (name === "--help" || name === "-h") options.help = true;
  }

  const command = positional.shift() ?? null;
  return { command, rest: positional, options };
}
