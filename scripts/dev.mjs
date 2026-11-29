// Runs the server (API + workers) and the Vite dev server together. Ctrl+C stops both.
import { spawn } from "node:child_process";

const children = [
  spawn("npm", ["run", "dev", "-w", "@jobhunter/server"], { stdio: "inherit" }),
  spawn("npm", ["run", "dev", "-w", "@jobhunter/web"], { stdio: "inherit" }),
];

let stopping = false;
function stopAll(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (child.exitCode === null) child.kill("SIGTERM");
  }
}

for (const child of children) {
  child.on("exit", (code) => stopAll(code ?? 1));
}
process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));
