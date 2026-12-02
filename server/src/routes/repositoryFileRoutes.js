const express = require("express");
const fs = require("fs/promises");
const path = require("path");
const Repository = require("../models/Repository");
const recordActivity = require("../utils/recordActivity");
const { repositoryPath, safeFilePath } = require("../utils/repositoryStorage");

const router = express.Router({ mergeParams: true });
const MAX_FILE_BYTES = 1024 * 1024;

async function getRepository(req, res) {
  const repository = await Repository.findById(req.params.repositoryId);
  const collaborator = repository?.collaborators.find((member) => String(member.user) === String(req.user._id));
  if (!repository || (repository.visibility === "private" && String(repository.owner) !== String(req.user._id) && !collaborator)) {
    res.status(404).json({ success: false, message: "Repository not found." });
    return null;
  }
  return repository;
}

function validatePath(repositoryRoot, requestedPath) {
  const filePath = String(requestedPath || "").replace(/\\/g, "/");
  if (filePath.split("/").includes(".git")) throw Object.assign(new Error("Git metadata is not available in the file explorer."), { statusCode: 400 });
  return safeFilePath(repositoryRoot, filePath);
}

async function buildTree(root, current, relative = "", depth = 0, count = { files: 0 }) {
  if (depth > 7 || count.files >= 1000) return [];
  const entries = await fs.readdir(current, { withFileTypes: true });
  const items = [];
  entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name === ".git" || entry.isSymbolicLink()) continue;
    if (!entry.isDirectory() && !entry.isFile()) continue;
    count.files += 1;
    if (count.files > 1000) break;
    const itemPath = relative ? `${relative}/${entry.name}` : entry.name;
    const absolute = path.join(current, entry.name);
    const stat = await fs.stat(absolute);
    const item = { name: entry.name, path: itemPath, type: entry.isDirectory() ? "directory" : "file", size: stat.size, updatedAt: stat.mtime };
    if (entry.isDirectory()) item.children = await buildTree(root, absolute, itemPath, depth + 1, count);
    items.push(item);
  }
  return items;
}

router.get("/tree", async (req, res, next) => {
  try {
    const repository = await getRepository(req, res);
    if (!repository) return;
    const root = repositoryPath(repository.id);
    const folder = req.query.path ? validatePath(root, req.query.path) : root;
    const stat = await fs.stat(folder);
    if (!stat.isDirectory()) return res.status(400).json({ success: false, message: "That path is not a folder." });
    const tree = await buildTree(root, folder, req.query.path || "");
    res.json({ success: true, path: req.query.path || "", tree });
  } catch (error) { next(error); }
});

router.get("/content", async (req, res, next) => {
  try {
    const repository = await getRepository(req, res);
    if (!repository) return;
    const root = repositoryPath(repository.id);
    const file = validatePath(root, req.query.path);
    const stat = await fs.stat(file);
    if (!stat.isFile()) return res.status(400).json({ success: false, message: "Choose a file to preview." });
    if (stat.size > MAX_FILE_BYTES) return res.status(413).json({ success: false, message: "Files larger than 1 MB can be downloaded but not previewed here." });
    const buffer = await fs.readFile(file);
    if (buffer.includes(0)) return res.json({ success: true, path: req.query.path, binary: true, content: "" });
    res.json({ success: true, path: req.query.path, binary: false, content: buffer.toString("utf8"), size: stat.size });
  } catch (error) {
    if (error.code === "ENOENT") return res.status(404).json({ success: false, message: "File not found." });
    next(error);
  }
});

router.put("/content", async (req, res, next) => {
  try {
    const repository = await getRepository(req, res);
    if (!repository) return;
    const collaborator = repository.collaborators.find((member) => String(member.user) === String(req.user._id));
    if (String(repository.owner) !== String(req.user._id) && !["write", "admin"].includes(collaborator?.permission)) return res.status(403).json({ success: false, message: "You do not have write access to this repository." });
    if (repository.archived) return res.status(409).json({ success: false, message: "Unarchive this repository before editing files." });
    if (typeof req.body.content !== "string") return res.status(400).json({ success: false, message: "File content must be text." });
    let fileContent;
    if (req.body.encoding === "base64") {
      if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(req.body.content)) return res.status(400).json({ success: false, message: "File upload contains invalid binary data." });
      fileContent = Buffer.from(req.body.content, "base64");
    } else {
      fileContent = Buffer.from(req.body.content, "utf8");
    }
    if (fileContent.length > MAX_FILE_BYTES) return res.status(413).json({ success: false, message: "Files are limited to 1 MB." });
    const root = repositoryPath(repository.id);
    const file = validatePath(root, req.body.path);
    let existed = false;
    try {
      const oldStat = await fs.lstat(file);
      if (oldStat.isSymbolicLink() || !oldStat.isFile()) return res.status(400).json({ success: false, message: "Only regular files can be edited." });
      existed = true;
    } catch (error) { if (error.code !== "ENOENT") throw error; }
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, fileContent, { flag: "w" });
    repository.updatedAt = new Date();
    await repository.save();
    await recordActivity({ user: req.user._id, repository: repository.id, repositoryName: repository.name, type: existed ? "file_updated" : "file_created", summary: `${existed ? "Updated" : "Created"} ${req.body.path}`, details: repository.name });
    res.json({ success: true, path: req.body.path, message: existed ? "File updated." : "File created." });
  } catch (error) { next(error); }
});

router.delete("/content", async (req, res, next) => {
  try {
    const repository = await getRepository(req, res);
    if (!repository) return;
    const collaborator = repository.collaborators.find((member) => String(member.user) === String(req.user._id));
    if (String(repository.owner) !== String(req.user._id) && !["write", "admin"].includes(collaborator?.permission)) return res.status(403).json({ success: false, message: "You do not have write access to this repository." });
    if (repository.archived) return res.status(409).json({ success: false, message: "Unarchive this repository before editing files." });
    const root = repositoryPath(repository.id);
    const file = validatePath(root, req.query.path);
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink()) return res.status(400).json({ success: false, message: "Only regular files can be deleted." });
    await fs.unlink(file);
    repository.updatedAt = new Date();
    await repository.save();
    await recordActivity({ user: req.user._id, repository: repository.id, repositoryName: repository.name, type: "file_deleted", summary: `Deleted ${req.query.path}`, details: repository.name });
    res.json({ success: true, message: "File deleted." });
  } catch (error) {
    if (error.code === "ENOENT") return res.status(404).json({ success: false, message: "File not found." });
    next(error);
  }
});

router.get("/download", async (req, res, next) => {
  try {
    const repository = await getRepository(req, res);
    if (!repository) return;
    const root = repositoryPath(repository.id);
    const file = validatePath(root, req.query.path);
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink()) return res.status(400).json({ success: false, message: "Choose a regular file to download." });
    res.download(file, path.basename(file), (error) => { if (error && !res.headersSent) next(error); });
  } catch (error) {
    if (error.code === "ENOENT") return res.status(404).json({ success: false, message: "File not found." });
    next(error);
  }
});

module.exports = router;
