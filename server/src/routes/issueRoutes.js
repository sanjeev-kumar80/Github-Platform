const express = require("express");
const mongoose = require("mongoose");
const Issue = require("../models/Issue");
const User = require("../models/User");
const Activity = require("../models/Activity");
const requireAuth = require("../middleware/requireAuth");
const { accessibleRepository, notifyUsers } = require("../utils/collaboration");

const router = express.Router({ mergeParams: true });
router.use(requireAuth);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

router.get("/:repositoryId/issues", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const filter = { repository: access.repository._id };
  if (["open", "closed"].includes(req.query.state)) filter.state = req.query.state;
  if (req.query.label) filter.labels = String(req.query.label).slice(0, 40);
  const issues = await Issue.find(filter).populate("author", "name username").populate("assignees", "name username").sort({ createdAt: -1 }).limit(100);
  res.json({ success: true, issues });
}));

router.post("/:repositoryId/issues", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const title = String(req.body.title || "").trim();
  const body = String(req.body.body || "").trim();
  if (title.length < 3 || title.length > 180) return res.status(400).json({ success: false, message: "Issue title must be 3–180 characters." });
  const assignees = Array.isArray(req.body.assignees) ? req.body.assignees.filter(mongoose.isValidObjectId).slice(0, 10) : [];
  if (assignees.length && await User.countDocuments({ _id: { $in: assignees }, isSuspended: false }) !== assignees.length) return res.status(400).json({ success: false, message: "One or more assignees could not be found." });
  const number = (await Issue.countDocuments({ repository: access.repository._id })) + 1;
  const issue = await Issue.create({ repository: access.repository._id, number, author: req.user._id, title, body, kind: req.body.kind === "bug" ? "bug" : "issue", labels: normalizeLabels(req.body.labels), milestone: String(req.body.milestone || "").trim().slice(0, 100), assignees });
  await issue.populate([{ path: "author", select: "name username" }, { path: "assignees", select: "name username" }]);
  await access.repository.updateOne({ updatedAt: new Date() });
  await Activity.create({ user: req.user._id, repository: access.repository._id, repositoryName: access.repository.name, type: "issue_created", summary: `Opened issue #${number}: ${title}` });
  await notifyUsers(assignees, { actor: req.user._id, type: "issue_assigned", message: `You were assigned issue #${number} in ${access.repository.name}.`, targetType: "issue", targetId: issue._id });
  res.status(201).json({ success: true, issue });
}));

router.patch("/:repositoryId/issues/:issueId", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  if (!mongoose.isValidObjectId(req.params.issueId)) return res.status(404).json({ success: false, message: "Issue not found." });
  const issue = await Issue.findOne({ _id: req.params.issueId, repository: access.repository._id });
  if (!issue) return res.status(404).json({ success: false, message: "Issue not found." });
  const canEdit = access.isOwner || ["write", "admin"].includes(access.collaborator?.permission) || String(issue.author) === String(req.user._id);
  if (!canEdit) return res.status(403).json({ success: false, message: "Only the issue author or a repository maintainer can update it." });
  if (["open", "closed"].includes(req.body.state)) issue.state = req.body.state;
  if (Array.isArray(req.body.labels)) issue.labels = normalizeLabels(req.body.labels);
  if (typeof req.body.milestone === "string") issue.milestone = req.body.milestone.trim().slice(0, 100);
  if (Array.isArray(req.body.assignees)) {
    const assignees = req.body.assignees.filter(mongoose.isValidObjectId).slice(0, 10);
    if (assignees.length !== await User.countDocuments({ _id: { $in: assignees }, isSuspended: false })) return res.status(400).json({ success: false, message: "One or more assignees could not be found." });
    issue.assignees = assignees;
  }
  await issue.save();
  await issue.populate([{ path: "author", select: "name username" }, { path: "assignees", select: "name username" }]);
  if (req.body.state === "closed") await notifyUsers([issue.author._id], { actor: req.user._id, type: "issue_closed", message: `Issue #${issue.number} was closed in ${access.repository.name}.`, targetType: "issue", targetId: issue._id });
  res.json({ success: true, issue });
}));

router.post("/:repositoryId/issues/:issueId/comments", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const issue = await Issue.findOne({ _id: req.params.issueId, repository: access.repository._id });
  if (!issue) return res.status(404).json({ success: false, message: "Issue not found." });
  const body = String(req.body.body || "").trim();
  if (!body || body.length > 10000) return res.status(400).json({ success: false, message: "Comment must be between 1 and 10,000 characters." });
  const comment = { author: req.user._id, body };
  issue.comments.push(comment);
  await issue.save();
  const mentions = [...body.matchAll(/@([a-z0-9-]{3,30})/gi)].map((match) => match[1].toLowerCase());
  const mentioned = mentions.length ? await User.find({ username: { $in: mentions } }).select("_id") : [];
  await notifyUsers([issue.author, ...issue.assignees, ...mentioned.map((user) => user._id)], { actor: req.user._id, type: "issue_comment", message: `New comment on issue #${issue.number} in ${access.repository.name}.`, targetType: "issue", targetId: issue._id });
  res.status(201).json({ success: true, comment: issue.comments.at(-1) });
}));

function normalizeLabels(labels) { return [...new Set(labels.map((label) => String(label).trim().toLowerCase()).filter(Boolean))].slice(0, 8).map((label) => label.slice(0, 40)); }

module.exports = router;
