const express = require("express");
const fs = require("fs/promises");
const Repository = require("../models/Repository");
const recordActivity = require("../utils/recordActivity");
const { git, gitOrNull, validBranchName } = require("../utils/git");
const { repositoryPath, safeFilePath } = require("../utils/repositoryStorage");

const router = express.Router({ mergeParams: true });
const wrapped = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

async function loadRepository(req, res, write = false) {
  const repository = await Repository.findById(req.params.repositoryId);
  const collaborator = repository?.collaborators.find((member) => String(member.user) === String(req.user._id));
  if (!repository || (repository.visibility === "private" && String(repository.owner) !== String(req.user._id) && !collaborator)) {
    res.status(404).json({ success: false, message: "Repository not found." });
    return null;
  }
  if (write && String(repository.owner) !== String(req.user._id) && !["write", "admin"].includes(collaborator?.permission)) {
    res.status(403).json({ success: false, message: "Only the repository owner can change Git history." });
    return null;
  }
  if (write && repository.archived) {
    res.status(409).json({ success: false, message: "Unarchive this repository before changing Git history." });
    return null;
  }
  return repository;
}

async function statusInfo(directory) {
  const [branch, status, mergeHead, unmergedResult] = await Promise.all([
    gitOrNull(directory, ["branch", "--show-current"]),
    gitOrNull(directory, ["status", "--porcelain=v1", "-z"]),
    gitOrNull(directory, ["rev-parse", "-q", "--verify", "MERGE_HEAD"]),
    gitOrNull(directory, ["diff", "--name-only", "--diff-filter=U", "-z"]),
  ]);
  const unmerged = (unmergedResult?.stdout || "").split("\0").filter(Boolean);
  const unresolved = new Set();
  for (const filePath of unmerged) {
    try {
      const content = await fs.readFile(safeFilePath(directory, filePath), "utf8");
      if (/^(<<<<<<< |=======|>>>>>>> )/m.test(content)) unresolved.add(filePath);
    } catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  const files = (status?.stdout || "").split("\0").filter(Boolean).map((line) => ({
    code: line.slice(0, 2).trim() || "?",
    path: line.slice(3),
    conflicted: unresolved.has(line.slice(3)),
  }));
  return { branch: branch?.stdout || "main", files, hasChanges: files.length > 0, merging: Boolean(mergeHead?.stdout) };
}

router.get("/status", wrapped(async (req, res) => {
  const repository = await loadRepository(req, res);
  if (!repository) return;
  const status = await statusInfo(repositoryPath(repository.id));
  res.json({ success: true, ...status });
}));

router.post("/init", wrapped(async (req, res) => {
  const repository = await loadRepository(req, res, true);
  if (!repository) return;
  const directory = repositoryPath(repository.id);
  await fs.mkdir(directory, { recursive: true });
  const alreadyInitialized = await gitOrNull(directory, ["rev-parse", "--is-inside-work-tree"]);
  if (alreadyInitialized?.stdout === "true") return res.json({ success: true, message: "Git is already initialized." });
  const initialized = await gitOrNull(directory, ["init", "-b", "main"]);
  if (!initialized) { await git(directory, ["init"]); await git(directory, ["checkout", "-b", "main"]); }
  repository.initialized = true;
  repository.defaultBranch = "main";
  await repository.save();
  res.json({ success: true, message: "Git repository initialized on main." });
}));

router.get("/branches", wrapped(async (req, res) => {
  const repository = await loadRepository(req, res);
  if (!repository) return;
  const directory = repositoryPath(repository.id);
  const [branchResult, current] = await Promise.all([
    gitOrNull(directory, ["branch", "--format=%(refname:short)"]),
    gitOrNull(directory, ["branch", "--show-current"]),
  ]);
  res.json({ success: true, current: current?.stdout || repository.defaultBranch, branches: (branchResult?.stdout || "").split("\n").filter(Boolean) });
}));

router.post("/branches", wrapped(async (req, res) => {
  const repository = await loadRepository(req, res, true);
  if (!repository) return;
  const name = String(req.body.name || "").trim();
  if (!validBranchName(name)) return res.status(400).json({ success: false, message: "Branch name contains unsupported characters." });
  const directory = repositoryPath(repository.id);
  await git(directory, ["switch", "-c", name]);
  repository.updatedAt = new Date();
  await repository.save();
  await recordActivity({ user: req.user._id, repository: repository.id, repositoryName: repository.name, type: "branch_created", summary: `Created branch ${name}`, details: repository.name });
  res.status(201).json({ success: true, branch: name, message: `Switched to ${name}.` });
}));

router.post("/checkout", wrapped(async (req, res) => {
  const repository = await loadRepository(req, res, true);
  if (!repository) return;
  const name = String(req.body.name || "");
  if (!validBranchName(name)) return res.status(400).json({ success: false, message: "Branch name is invalid." });
  const directory = repositoryPath(repository.id);
  const branches = await git(directory, ["branch", "--format=%(refname:short)"]);
  if (!branches.stdout.split("\n").includes(name)) return res.status(404).json({ success: false, message: "Branch not found." });
  await git(directory, ["switch", name]);
  res.json({ success: true, branch: name });
}));

router.post("/commit", wrapped(async (req, res) => {
  const repository = await loadRepository(req, res, true);
  if (!repository) return;
  const message = String(req.body.message || "").trim();
  if (!message || message.length > 160) return res.status(400).json({ success: false, message: "Commit message must be between 1 and 160 characters." });
  const directory = repositoryPath(repository.id);
  const before = await git(directory, ["status", "--porcelain=v1"]);
  if (!before.stdout) return res.status(400).json({ success: false, message: "There are no changes to commit." });
  const status = await statusInfo(directory);
  const conflicted = status.files.filter((file) => file.conflicted).map((file) => file.path);
  if (conflicted.length) return res.status(409).json({ success: false, message: "Resolve each conflict marker before committing.", conflicts: conflicted });
  await git(directory, ["add", "-A"]);
  await git(directory, ["-c", `user.name=${req.user.name}`, "-c", `user.email=${req.user.email}`, "commit", "-m", message]);
  repository.updatedAt = new Date();
  await repository.save();
  const hash = await git(directory, ["rev-parse", "HEAD"]);
  await recordActivity({ user: req.user._id, repository: repository.id, repositoryName: repository.name, type: "commit_created", summary: `Committed to ${repository.name}`, details: message });
  res.status(201).json({ success: true, hash: hash.stdout, message });
}));

router.get("/commits", wrapped(async (req, res) => {
  const repository = await loadRepository(req, res);
  if (!repository) return;
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
  const result = await gitOrNull(repositoryPath(repository.id), ["log", `-${limit}`, "--date=iso-strict", "--format=%H%x1f%an%x1f%ae%x1f%ad%x1f%s"]);
  const commits = (result?.stdout || "").split("\n").filter(Boolean).map((line) => {
    const [hash, author, email, date, message] = line.split("\x1f");
    return { hash, shortHash: hash?.slice(0, 7), author, email, date, message };
  });
  res.json({ success: true, commits });
}));

router.get("/diff", wrapped(async (req, res) => {
  const repository = await loadRepository(req, res);
  if (!repository) return;
  const directory = repositoryPath(repository.id);
  const file = req.query.path ? safeFilePath(directory, req.query.path) : null;
  if (String(req.query.path || "").split(/[\\/]/).includes(".git")) return res.status(400).json({ success: false, message: "Git metadata is not available." });
  const workingTree = await statusInfo(directory);
  const args = file ? ["diff", "--", req.query.path] : ["diff"];
  const unstaged = await git(directory, args);
  const staged = await git(directory, file ? ["diff", "--cached", "--", req.query.path] : ["diff", "--cached"]);
  const diffParts = [unstaged.stdout, staged.stdout].filter(Boolean);
  const untracked = workingTree.files.filter((item) => item.code === "??" && (!req.query.path || item.path === req.query.path));
  for (const item of untracked) {
    const content = await fs.readFile(safeFilePath(directory, item.path));
    if (content.includes(0)) { diffParts.push(`Binary file added: ${item.path}`); continue; }
    const lines = content.toString("utf8").split("\n");
    diffParts.push([`diff --devspace a/${item.path} b/${item.path}`, `new file (${lines.length} lines)`, `+++ b/${item.path}`, ...lines.map((line) => `+${line}`)].join("\n"));
  }
  res.json({ success: true, diff: diffParts.join("\n") });
}));

router.post("/merge", wrapped(async (req, res) => {
  const repository = await loadRepository(req, res, true);
  if (!repository) return;
  const branch = String(req.body.branch || "");
  if (!validBranchName(branch)) return res.status(400).json({ success: false, message: "Branch name is invalid." });
  const directory = repositoryPath(repository.id);
  const current = await git(directory, ["branch", "--show-current"]);
  if (current.stdout === branch) return res.status(400).json({ success: false, message: "Choose a different branch to merge." });
  try {
    await git(directory, ["merge", "--no-edit", branch]);
    repository.updatedAt = new Date();
    await repository.save();
    await recordActivity({ user: req.user._id, repository: repository.id, repositoryName: repository.name, type: "branch_merged", summary: `Merged ${branch} into ${current.stdout}`, details: repository.name });
    res.json({ success: true, message: `Merged ${branch} into ${current.stdout}.` });
  } catch (error) {
    const status = await statusInfo(directory);
    const conflicts = status.files.filter((file) => file.conflicted).map((file) => file.path);
    if (conflicts.length) return res.status(409).json({ success: false, message: "Merge has conflicts. Edit each conflicted file, then finish the merge.", conflicts });
    throw error;
  }
}));

router.post("/merge/continue", wrapped(async (req, res) => {
  const repository = await loadRepository(req, res, true);
  if (!repository) return;
  const directory = repositoryPath(repository.id);
  const state = await statusInfo(directory);
  if (!state.merging) return res.status(409).json({ success: false, message: "There is no merge waiting to be finished." });
  const conflicts = state.files.filter((file) => file.conflicted).map((file) => file.path);
  if (conflicts.length) return res.status(409).json({ success: false, message: "Resolve all conflicts first.", conflicts });
  await git(directory, ["add", "-A"]);
  await git(directory, ["-c", `user.name=${req.user.name}`, "-c", `user.email=${req.user.email}`, "commit", "--no-edit"]);
  repository.updatedAt = new Date();
  await repository.save();
  const current = await git(directory, ["branch", "--show-current"]);
  await recordActivity({ user: req.user._id, repository: repository.id, repositoryName: repository.name, type: "branch_merged", summary: `Finished merge on ${current.stdout}`, details: repository.name });
  res.json({ success: true, message: "Merge completed." });
}));

module.exports = router;
