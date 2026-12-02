const express = require("express");
const fs = require("fs/promises");
const mongoose = require("mongoose");
const Repository = require("../models/Repository");
const User = require("../models/User");
const requireAuth = require("../middleware/requireAuth");
const recordActivity = require("../utils/recordActivity");
const { git, gitOrNull } = require("../utils/git");
const { repositoryPath, storageRoot } = require("../utils/repositoryStorage");
const fileRoutes = require("./repositoryFileRoutes");
const gitRoutes = require("./repositoryGitRoutes");

const router = express.Router();
router.use(requireAuth);
router.use("/:repositoryId/files", fileRoutes);
router.use("/:repositoryId/git", gitRoutes);
router.use(require("./issueRoutes"));
router.use(require("./pullRequestRoutes"));
router.use(require("./discussionRoutes"));
const wrapped = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const isOwner = (repository, userId) => String(repository.owner?._id || repository.owner) === String(userId);
const validRepositoryName = (name) => typeof name === "string" && /^[A-Za-z0-9_.-]{1,100}$/.test(name) && !/^\.+$/.test(name);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function accessibleRepository(id, userId) {
  if (!mongoose.isValidObjectId(id)) return null;
  const repository = await Repository.findById(id).populate("owner", "name email");
  const collaborator = repository?.collaborators.find((member) => String(member.user) === String(userId));
  if (!repository || (repository.visibility === "private" && !isOwner(repository, userId) && !collaborator)) return null;
  return repository;
}

function presentRepository(repository, userId) {
  return {
    id: repository.id,
    name: repository.name,
    description: repository.description,
    visibility: repository.visibility,
    archived: repository.archived,
    owner: { id: repository.owner.id || String(repository.owner), name: repository.owner.name || "Developer" },
    starCount: repository.stars.length,
    watcherCount: repository.watchers.length,
    forkCount: repository.forksCount,
    forkedFrom: repository.forkedFrom,
    defaultBranch: repository.defaultBranch,
    isStarred: repository.stars.some((id) => String(id) === String(userId)),
    isWatching: repository.watchers.some((id) => String(id) === String(userId)),
    isOwner: isOwner(repository, userId),
    createdAt: repository.createdAt,
    updatedAt: repository.updatedAt,
  };
}

router.get("/", wrapped(async (req, res) => {
  const query = String(req.query.search || "").trim().slice(0, 80);
  const filter = { $or: [{ owner: req.user._id }, { visibility: "public" }, { "collaborators.user": req.user._id }] };
  if (query) filter.name = new RegExp(escapeRegex(query), "i");
  const repositories = await Repository.find(filter).populate("owner", "name").sort({ updatedAt: -1 }).limit(50);
  res.json({ success: true, repositories: repositories.map((repository) => presentRepository(repository, req.user._id)) });
}));

router.post("/", wrapped(async (req, res) => {
  const name = String(req.body.name || "").trim();
  const description = String(req.body.description || "").trim();
  const visibility = req.body.visibility === "private" ? "private" : "public";
  if (!validRepositoryName(name)) return res.status(400).json({ success: false, message: "Use 1–100 letters, numbers, dots, underscores or hyphens for the repository name." });
  if (description.length > 350) return res.status(400).json({ success: false, message: "Description must be 350 characters or fewer." });
  if (await Repository.exists({ owner: req.user._id, name })) return res.status(409).json({ success: false, message: "You already have a repository with that name." });

  const repositoryId = new mongoose.Types.ObjectId();
  const repository = await Repository.create({ _id: repositoryId, owner: req.user._id, name, description, visibility, initialized: false });
  const directory = repositoryPath(repository.id);
  try {
    await fs.mkdir(storageRoot, { recursive: true });
    await fs.mkdir(directory, { recursive: true });
    const initialized = await gitOrNull(directory, ["init", "-b", "main"]);
    if (!initialized) {
      await git(directory, ["init"]);
      await git(directory, ["checkout", "-b", "main"]);
    }
    if (req.body.initializeReadme) {
      await fs.writeFile(`${directory}/README.md`, `# ${name}\n\n${description || "A new project built with DevSpace."}\n`, "utf8");
      await git(directory, ["add", "README.md"]);
      await git(directory, ["-c", `user.name=${req.user.name}`, "-c", `user.email=${req.user.email}`, "commit", "-m", "Initial commit"]);
    }
    repository.initialized = true;
    await repository.save();
  } catch (error) {
    await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
    await Repository.deleteOne({ _id: repository._id });
    throw error;
  }

  await recordActivity({ user: req.user._id, repository: repository.id, repositoryName: name, type: "repository_created", summary: `Created ${name}`, details: description });
  await repository.populate("owner", "name");
  res.status(201).json({ success: true, repository: presentRepository(repository, req.user._id) });
}));

router.get("/:repositoryId", wrapped(async (req, res) => {
  const repository = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (!repository) return res.status(404).json({ success: false, message: "Repository not found." });
  const directory = repositoryPath(repository.id);
  const branch = await gitOrNull(directory, ["branch", "--show-current"]);
  const [branches, latestCommit] = await Promise.all([
    gitOrNull(directory, ["branch", "--format=%(refname:short)"]),
    gitOrNull(directory, ["log", "-1", "--format=%H%x1f%s%x1f%an%x1f%ad", "--date=relative"]),
  ]);
  res.json({
    success: true,
    repository: presentRepository(repository, req.user._id),
    git: { currentBranch: branch?.stdout || repository.defaultBranch, branches: branches?.stdout.split("\n").filter(Boolean) || [], latestCommit: latestCommit?.stdout || null },
  });
}));

router.patch("/:repositoryId", wrapped(async (req, res) => {
  const repository = await Repository.findOne({ _id: req.params.repositoryId, owner: req.user._id }).populate("owner", "name");
  if (!repository) return res.status(404).json({ success: false, message: "Repository not found." });
  if (typeof req.body.description === "string") {
    const description = req.body.description.trim();
    if (description.length > 350) return res.status(400).json({ success: false, message: "Description must be 350 characters or fewer." });
    repository.description = description;
  }
  if (typeof req.body.name === "string") {
    const name = req.body.name.trim();
    if (!validRepositoryName(name)) return res.status(400).json({ success: false, message: "Repository name is invalid." });
    repository.name = name;
  }
  if (req.body.visibility === "public" || req.body.visibility === "private") repository.visibility = req.body.visibility;
  await repository.save();
  res.json({ success: true, repository: presentRepository(repository, req.user._id) });
}));

router.patch("/:repositoryId/archive", wrapped(async (req, res) => {
  const repository = await Repository.findOne({ _id: req.params.repositoryId, owner: req.user._id });
  if (!repository) return res.status(404).json({ success: false, message: "Repository not found." });
  repository.archived = Boolean(req.body.archived);
  await repository.save();
  if (repository.archived) await recordActivity({ user: req.user._id, repository: repository.id, repositoryName: repository.name, type: "repository_archived", summary: `Archived ${repository.name}` });
  res.json({ success: true, repository: { id: repository.id, archived: repository.archived } });
}));

router.post("/:repositoryId/transfer", wrapped(async (req, res) => {
  const repository = await Repository.findOne({ _id: req.params.repositoryId, owner: req.user._id });
  if (!repository) return res.status(404).json({ success: false, message: "Repository not found." });
  const target = await User.findOne({ email: String(req.body.email || "").trim().toLowerCase(), isEmailVerified: true });
  if (!target) return res.status(404).json({ success: false, message: "A verified account with that email was not found." });
  if (String(target.id) === String(req.user.id)) return res.status(400).json({ success: false, message: "This account already owns the repository." });
  if (await Repository.exists({ owner: target._id, name: repository.name })) return res.status(409).json({ success: false, message: "The receiving account already has a repository with this name." });
  const previousOwner = repository.owner;
  repository.owner = target._id;
  await repository.save();
  await recordActivity({ user: previousOwner, repository: repository.id, repositoryName: repository.name, type: "repository_transferred", summary: `Transferred ${repository.name} to ${target.name}` });
  res.json({ success: true, message: `Repository transferred to ${target.name}.` });
}));

async function forkRepository(req, res) {
  const source = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (!source) return res.status(404).json({ success: false, message: "Repository not found." });
  const requestedName = String(req.body.name || `${source.name}-fork`).trim();
  if (!validRepositoryName(requestedName)) return res.status(400).json({ success: false, message: "Repository name is invalid." });
  if (await Repository.exists({ owner: req.user._id, name: requestedName })) return res.status(409).json({ success: false, message: "You already have a repository with that name." });

  const fork = await Repository.create({ owner: req.user._id, name: requestedName, description: source.description, visibility: req.body.visibility === "private" ? "private" : "public", forkedFrom: source._id, initialized: false });
  const sourcePath = repositoryPath(source.id);
  const forkPath = repositoryPath(fork.id);
  try {
    await fs.mkdir(storageRoot, { recursive: true });
    await git(storageRoot, ["clone", "--local", "--", sourcePath, forkPath]);
    await git(forkPath, ["remote", "remove", "origin"]);
    fork.initialized = true;
    fork.defaultBranch = source.defaultBranch;
    await fork.save();
  } catch (error) {
    await fs.rm(forkPath, { recursive: true, force: true }).catch(() => {});
    await Repository.deleteOne({ _id: fork._id });
    throw error;
  }
  source.forksCount += 1;
  await source.save();
  await recordActivity({ user: req.user._id, repository: fork.id, repositoryName: fork.name, type: "repository_forked", summary: `Forked ${source.name}` });
  await fork.populate("owner", "name");
  res.status(201).json({ success: true, repository: presentRepository(fork, req.user._id) });
}

router.post("/:repositoryId/fork", wrapped(forkRepository));
router.post("/:repositoryId/clone", wrapped(forkRepository));

router.post("/:repositoryId/star", wrapped(async (req, res) => toggleRelationship(req, res, "stars", "repository_starred", "starred", "star")));
router.post("/:repositoryId/watch", wrapped(async (req, res) => toggleRelationship(req, res, "watchers", "repository_watched", "watching", "watch")));

async function toggleRelationship(req, res, field, type, verb, label) {
  const repository = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (!repository) return res.status(404).json({ success: false, message: "Repository not found." });
  const index = repository[field].findIndex((id) => String(id) === String(req.user._id));
  const active = index < 0;
  if (active) repository[field].push(req.user._id); else repository[field].splice(index, 1);
  await repository.save();
  if (active) await recordActivity({ user: req.user._id, repository: repository.id, repositoryName: repository.name, type, summary: `${label === "star" ? "Starred" : "Started watching"} ${repository.name}` });
  res.json({ success: true, [verb]: active, count: repository[field].length });
}

router.delete("/:repositoryId", wrapped(async (req, res) => {
  const repository = await Repository.findOne({ _id: req.params.repositoryId, owner: req.user._id });
  if (!repository) return res.status(404).json({ success: false, message: "Repository not found." });
  await fs.rm(repositoryPath(repository.id), { recursive: true, force: true });
  await Repository.deleteOne({ _id: repository._id });
  await recordActivity({ user: req.user._id, repository: null, repositoryName: repository.name, type: "repository_archived", summary: `Deleted ${repository.name}` });
  res.json({ success: true, message: "Repository deleted." });
}));

module.exports = router;
