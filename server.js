// Compatibility entry point for older local start commands. The server is now Go.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const child = spawn("sh", ["dev.sh"], {
  cwd: fileURLToPath(new URL(".", import.meta.url)),
  stdio: "inherit",
});
child.on("exit", (code) => { process.exitCode = code ?? 1; });
