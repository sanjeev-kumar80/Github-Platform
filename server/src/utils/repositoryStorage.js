const path = require("path");

const storageRoot = path.resolve(process.env.REPOSITORIES_DIR || path.join(__dirname, "../../storage/repositories"));

function repositoryPath(repositoryId) {
  if (!/^[a-f\d]{24}$/i.test(String(repositoryId))) throw Object.assign(new Error("Invalid repository id."), { statusCode: 400 });
  return path.join(storageRoot, String(repositoryId));
}

function safeFilePath(repositoryRoot, filePath) {
  const normalized = String(filePath || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("\0")) throw Object.assign(new Error("Choose a file path."), { statusCode: 400 });
  const segments = normalized.split("/");
  if (segments.some((segment) => segment === ".." || segment.includes(":"))) throw Object.assign(new Error("That path is outside this repository."), { statusCode: 400 });
  const resolved = path.resolve(repositoryRoot, ...segments.filter((segment) => segment && segment !== "."));
  const relative = path.relative(repositoryRoot, resolved);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw Object.assign(new Error("That path is outside this repository."), { statusCode: 400 });
  }
  return resolved;
}

module.exports = { repositoryPath, safeFilePath, storageRoot };
