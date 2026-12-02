const { execFile } = require("child_process");
const { promisify } = require("util");
const execFileAsync = promisify(execFile);

async function git(cwd, args, options = {}) {
  try {
    const { stdout, stderr } = await execFileAsync("git", args, {
      cwd,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
      timeout: options.timeout || 30000,
      encoding: "utf8",
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    });
    return { stdout: stdout.trimEnd(), stderr: stderr.trimEnd() };
  } catch (error) {
    const message = error.stderr?.trim() || error.message || "Git command failed.";
    throw Object.assign(new Error(message), { statusCode: error.code === 1 ? 400 : 500, gitCode: error.code });
  }
}

async function gitOrNull(cwd, args) {
  try { return await git(cwd, args); } catch { return null; }
}

function validBranchName(name) {
  return typeof name === "string" && name.length <= 100 && /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(name) && !name.includes("..") && !name.endsWith("/") && !name.endsWith(".");
}

module.exports = { git, gitOrNull, validBranchName };
