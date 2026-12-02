const express = require("express");
const fs = require("fs/promises");
const path = require("path");
const Issue = require("../models/Issue");
const Repository = require("../models/Repository");
const User = require("../models/User");
const requireAuth = require("../middleware/requireAuth");
const { repositoryPath } = require("../utils/repositoryStorage");

const router = express.Router();
router.use(requireAuth);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

router.get("/", async (req, res, next) => {
  try {
    const query = String(req.query.q || "").trim().slice(0, 100);
    const type = ["all", "repositories", "users", "issues", "code"].includes(req.query.type) ? req.query.type : "all";
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 50);
    if (query.length < 2) return res.status(400).json({ success: false, message: "Search needs at least two characters." });
    const regex = new RegExp(escapeRegex(query), "i");
    const results = {};
    if (type === "all" || type === "repositories") {
      const repos = await Repository.find({ $and: [{ $or: [{ owner: req.user._id }, { visibility: "public" }, { "collaborators.user": req.user._id }] }, { $or: [{ name: regex }, { description: regex }] }] }).populate("owner", "name username").sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit);
      results.repositories = repos.map((repo) => ({ id: repo.id, name: repo.name, description: repo.description, visibility: repo.visibility, owner: repo.owner, stars: repo.stars.length }));
    }
    if (type === "all" || type === "users") {
      const users = await User.find({ isSuspended: false, profileVisibility: "public", $or: [{ name: regex }, { username: regex }] }).select("name username bio skills followers").limit(limit);
      results.users = users.map((user) => ({ id: user.id, name: user.name, username: user.username || user.id, bio: user.bio, skills: user.skills, followers: user.followers.length }));
    }
    if (type === "all" || type === "issues") {
      const repos = await Repository.find({ $or: [{ owner: req.user._id }, { visibility: "public" }, { "collaborators.user": req.user._id }] }).select("_id name");
      const issues = await Issue.find({ repository: { $in: repos.map((repo) => repo._id) }, $or: [{ title: regex }, { body: regex }] }).populate("author", "name username").sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).populate("repository", "name");
      results.issues = issues;
    }
    if (type === "all" || type === "code") results.code = await searchCode(query, req.user._id, limit);
    const total = Object.values(results).reduce((sum, list) => sum + list.length, 0);
    res.json({ success: true, query, type, page, limit, total, results });
  } catch (error) { next(error); }
});

async function searchCode(query, userId, limit) {
  const repositories = await Repository.find({ $or: [{ owner: userId }, { visibility: "public" }, { "collaborators.user": userId }] }).populate("owner", "username name").sort({ updatedAt: -1 }).limit(80);
  const results = [];
  const searchValue = query.toLowerCase();
  for (const repository of repositories) {
    if (results.length >= limit) break;
    const root = repositoryPath(repository.id);
    await visit(root, root, repository, searchValue, results, limit, 0);
  }
  return results;
}

async function visit(root, current, repository, searchValue, results, limit, depth) {
  if (depth > 7 || results.length >= limit) return;
  let entries;
  try { entries = await fs.readdir(current, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (results.length >= limit) break;
    if (entry.name === ".git" || entry.isSymbolicLink()) continue;
    const absolute = path.join(current, entry.name);
    if (entry.isDirectory()) { await visit(root, absolute, repository, searchValue, results, limit, depth + 1); continue; }
    if (!entry.isFile()) continue;
    try {
      const stat = await fs.stat(absolute);
      if (stat.size > 160000) continue;
      const content = await fs.readFile(absolute, "utf8");
      const line = content.split("\n").findIndex((item) => item.toLowerCase().includes(searchValue));
      if (line >= 0) results.push({ repositoryId: repository.id, repository: repository.name, owner: repository.owner.username || repository.owner.name, path: path.relative(root, absolute).replace(/\\/g, "/"), line: line + 1, snippet: content.split("\n")[line].trim().slice(0, 200) });
    } catch { /* skip unreadable files */ }
  }
}

module.exports = router;
