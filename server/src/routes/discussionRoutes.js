const express = require("express");
const Discussion = require("../models/Discussion");
const Activity = require("../models/Activity");
const requireAuth = require("../middleware/requireAuth");
const { accessibleRepository, notifyUsers } = require("../utils/collaboration");

const router = express.Router({ mergeParams: true });
router.use(requireAuth);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

router.get("/:repositoryId/discussions", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const discussions = await Discussion.find({ repository: access.repository._id }).populate("author", "name username").sort({ updatedAt: -1 }).limit(100);
  res.json({ success: true, discussions });
}));

router.post("/:repositoryId/discussions", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const title = String(req.body.title || "").trim();
  const body = String(req.body.body || "").trim();
  if (title.length < 3 || title.length > 180 || !body || body.length > 20000) return res.status(400).json({ success: false, message: "Add a 3–180 character title and discussion text." });
  const category = ["general", "ideas", "help", "announcements"].includes(req.body.category) ? req.body.category : "general";
  const discussion = await Discussion.create({ repository: access.repository._id, author: req.user._id, title, body, category });
  await discussion.populate("author", "name username");
  await Activity.create({ user: req.user._id, repository: access.repository._id, repositoryName: access.repository.name, type: "discussion_created", summary: `Started discussion: ${title}` });
  await notifyUsers(access.repository.watchers, { actor: req.user._id, type: "discussion_created", message: `A new discussion was started in ${access.repository.name}.`, targetType: "discussion", targetId: discussion._id });
  res.status(201).json({ success: true, discussion });
}));

router.post("/:repositoryId/discussions/:discussionId/comments", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const discussion = await Discussion.findOne({ _id: req.params.discussionId, repository: access.repository._id });
  if (!discussion || discussion.closed) return res.status(404).json({ success: false, message: "Open discussion not found." });
  const body = String(req.body.body || "").trim();
  if (!body || body.length > 10000) return res.status(400).json({ success: false, message: "Comment must be between 1 and 10,000 characters." });
  discussion.comments.push({ author: req.user._id, body });
  await discussion.save();
  const mentions = [...body.matchAll(/@([a-z0-9-]{3,30})/gi)].map((match) => match[1].toLowerCase());
  const User = require("../models/User");
  const mentioned = mentions.length ? await User.find({ username: { $in: mentions } }).select("_id") : [];
  await notifyUsers([discussion.author, ...mentioned.map((user) => user._id), ...access.repository.watchers], { actor: req.user._id, type: "discussion_comment", message: `New reply in “${discussion.title}”.`, targetType: "discussion", targetId: discussion._id });
  res.status(201).json({ success: true, comments: discussion.comments });
}));

router.patch("/:repositoryId/discussions/:discussionId/close", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const discussion = await Discussion.findOne({ _id: req.params.discussionId, repository: access.repository._id });
  if (!discussion) return res.status(404).json({ success: false, message: "Discussion not found." });
  if (!access.isOwner && String(discussion.author) !== String(req.user._id)) return res.status(403).json({ success: false, message: "Only the discussion author or repository owner can close it." });
  discussion.closed = req.body.closed !== false;
  await discussion.save();
  res.json({ success: true, discussion });
}));

module.exports = router;
