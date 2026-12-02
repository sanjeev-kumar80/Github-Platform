const express = require("express");
const fs = require("fs/promises");
const User = require("../models/User");
const Repository = require("../models/Repository");
const Issue = require("../models/Issue");
const PullRequest = require("../models/PullRequest");
const Report = require("../models/Report");
const AuditLog = require("../models/AuditLog");
const requireAuth = require("../middleware/requireAuth");
const requireAdmin = require("../middleware/requireAdmin");
const { repositoryPath } = require("../utils/repositoryStorage");
const { audit } = require("../utils/collaboration");

const router = express.Router();
router.use(requireAuth, requireAdmin);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

router.get("/overview", wrap(async (_req, res) => {
  const [users, suspended, repositories, privateRepositories, issues, pullRequests, reports, recentAudit] = await Promise.all([
    User.countDocuments(), User.countDocuments({ isSuspended: true }), Repository.countDocuments(), Repository.countDocuments({ visibility: "private" }),
    Issue.countDocuments({ state: "open" }), PullRequest.countDocuments({ state: "open" }), Report.countDocuments({ status: { $in: ["open", "reviewing"] } }),
    AuditLog.find().populate("actor", "name username").sort({ createdAt: -1 }).limit(12),
  ]);
  const since = new Date(Date.now() - 30 * 86400000);
  const [newUsers, newRepositories] = await Promise.all([User.countDocuments({ createdAt: { $gte: since } }), Repository.countDocuments({ createdAt: { $gte: since } })]);
  res.json({ success: true, stats: { users, suspended, repositories, privateRepositories, openIssues: issues, openPullRequests: pullRequests, pendingReports: reports, newUsers, newRepositories }, recentAudit });
}));

router.get("/users", wrap(async (req, res) => {
  const search = String(req.query.search || "").trim().slice(0, 80);
  const filter = {};
  if (search) { const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); filter.$or = [{ name: regex }, { username: regex }, { email: regex }]; }
  const users = await User.find(filter).select("name username email role isEmailVerified isSuspended createdAt").sort({ createdAt: -1 }).limit(100);
  res.json({ success: true, users });
}));

router.patch("/users/:userId", wrap(async (req, res) => {
  if (String(req.user._id) === req.params.userId && (req.body.isSuspended === true || req.body.role === "user")) return res.status(400).json({ success: false, message: "You cannot remove your own admin access or suspend your account." });
  const user = await User.findById(req.params.userId);
  if (!user) return res.status(404).json({ success: false, message: "User not found." });
  if (typeof req.body.isSuspended === "boolean") { user.isSuspended = req.body.isSuspended; if (user.isSuspended) user.sessionVersion += 1; }
  if (["user", "admin"].includes(req.body.role)) user.role = req.body.role;
  await user.save();
  await audit({ actor: req.user._id, action: user.isSuspended ? "user.suspended" : "user.updated", targetType: "user", targetId: user._id, details: user.email });
  res.json({ success: true, user: { id: user.id, name: user.name, username: user.username, email: user.email, role: user.role, isSuspended: user.isSuspended } });
}));

router.get("/repositories", wrap(async (req, res) => {
  const repositories = await Repository.find().populate("owner", "name username email").sort({ createdAt: -1 }).limit(200);
  res.json({ success: true, repositories });
}));

router.patch("/repositories/:repositoryId", wrap(async (req, res) => {
  const repository = await Repository.findById(req.params.repositoryId);
  if (!repository) return res.status(404).json({ success: false, message: "Repository not found." });
  if (typeof req.body.archived === "boolean") repository.archived = req.body.archived;
  if (["public", "private"].includes(req.body.visibility)) repository.visibility = req.body.visibility;
  await repository.save();
  await audit({ actor: req.user._id, action: "repository.moderated", targetType: "repository", targetId: repository._id, details: `${repository.visibility}${repository.archived ? ", archived" : ""}` });
  res.json({ success: true, message: "Repository moderation updated." });
}));

router.delete("/repositories/:repositoryId", wrap(async (req, res) => {
  const repository = await Repository.findById(req.params.repositoryId);
  if (!repository) return res.status(404).json({ success: false, message: "Repository not found." });
  await fs.rm(repositoryPath(repository.id), { recursive: true, force: true });
  await Repository.deleteOne({ _id: repository._id });
  await audit({ actor: req.user._id, action: "repository.deleted_by_admin", targetType: "repository", targetId: repository._id, details: repository.name });
  res.json({ success: true, message: "Repository removed." });
}));

router.get("/reports", wrap(async (req, res) => {
  const status = ["open", "reviewing", "resolved", "dismissed"].includes(req.query.status) ? req.query.status : undefined;
  const reports = await Report.find(status ? { status } : {}).populate("reporter", "name username email").populate("reviewer", "name username").sort({ createdAt: -1 }).limit(200);
  res.json({ success: true, reports });
}));

router.patch("/reports/:reportId", wrap(async (req, res) => {
  const report = await Report.findById(req.params.reportId);
  if (!report) return res.status(404).json({ success: false, message: "Report not found." });
  if (!["reviewing", "resolved", "dismissed", "open"].includes(req.body.status)) return res.status(400).json({ success: false, message: "Choose a valid report status." });
  report.status = req.body.status;
  report.resolution = String(req.body.resolution || "").slice(0, 1000);
  report.reviewer = req.user._id;
  await report.save();
  await audit({ actor: req.user._id, action: "report.reviewed", targetType: "report", targetId: report._id, details: report.status });
  res.json({ success: true, report });
}));

router.get("/audit", wrap(async (req, res) => {
  const logs = await AuditLog.find().populate("actor", "name username email").sort({ createdAt: -1 }).limit(Math.min(Number(req.query.limit) || 100, 250));
  res.json({ success: true, logs });
}));

router.get("/analytics", wrap(async (_req, res) => {
  const start = new Date(Date.now() - 90 * 86400000);
  const [users, repositories, issues, pullRequests] = await Promise.all([
    User.aggregate([{ $match: { createdAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Repository.aggregate([{ $match: { createdAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Issue.countDocuments(), PullRequest.countDocuments(),
  ]);
  res.json({ success: true, since: start, users, repositories, totals: { issues, pullRequests } });
}));

module.exports = router;
