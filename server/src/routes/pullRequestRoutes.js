const express = require("express");
const mongoose = require("mongoose");
const PullRequest = require("../models/PullRequest");
const Activity = require("../models/Activity");
const requireAuth = require("../middleware/requireAuth");
const { accessibleRepository, notifyUsers } = require("../utils/collaboration");
const { git, gitOrNull, validBranchName } = require("../utils/git");
const { repositoryPath } = require("../utils/repositoryStorage");

const router = express.Router({ mergeParams: true });
router.use(requireAuth);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

router.get("/:repositoryId/pulls", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const filter = { repository: access.repository._id };
  if (["open", "closed", "merged"].includes(req.query.state)) filter.state = req.query.state;
  const pullRequests = await PullRequest.find(filter).populate("author", "name username").sort({ createdAt: -1 }).limit(100);
  res.json({ success: true, pullRequests });
}));

router.get("/:repositoryId/pulls/compare", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const { base, head } = req.query;
  if (!validBranchName(String(base || "")) || !validBranchName(String(head || ""))) return res.status(400).json({ success: false, message: "Choose valid base and head branches." });
  const directory = repositoryPath(access.repository.id);
  const refs = await git(directory, ["branch", "--format=%(refname:short)"]);
  const branches = refs.stdout.split("\n");
  if (!branches.includes(String(base)) || !branches.includes(String(head))) return res.status(404).json({ success: false, message: "One or both branches were not found." });
  if (base === head) return res.status(400).json({ success: false, message: "Choose two different branches." });
  const [summary, diff] = await Promise.all([
    git(directory, ["rev-list", "--left-right", "--count", `${base}...${head}`]),
    git(directory, ["diff", "--stat", `${base}...${head}`]),
  ]);
  const [behind, ahead] = summary.stdout.split(/\s+/).map(Number);
  res.json({ success: true, base, head, ahead, behind, diff: diff.stdout });
}));

router.post("/:repositoryId/pulls", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const title = String(req.body.title || "").trim();
  const headBranch = String(req.body.headBranch || "");
  const baseBranch = String(req.body.baseBranch || access.repository.defaultBranch);
  if (title.length < 3 || title.length > 180) return res.status(400).json({ success: false, message: "Pull request title must be 3–180 characters." });
  if (!validBranchName(headBranch) || !validBranchName(baseBranch) || headBranch === baseBranch) return res.status(400).json({ success: false, message: "Choose two different valid branches." });
  const directory = repositoryPath(access.repository.id);
  const refs = await git(directory, ["branch", "--format=%(refname:short)"]);
  const branches = refs.stdout.split("\n");
  if (!branches.includes(headBranch) || !branches.includes(baseBranch)) return res.status(404).json({ success: false, message: "One or both branches were not found." });
  const number = (await PullRequest.countDocuments({ repository: access.repository._id })) + 1;
  const pullRequest = await PullRequest.create({ repository: access.repository._id, number, author: req.user._id, title, body: String(req.body.body || "").slice(0, 20000), headBranch, baseBranch });
  await pullRequest.populate("author", "name username");
  await Activity.create({ user: req.user._id, repository: access.repository._id, repositoryName: access.repository.name, type: "pull_request_created", summary: `Opened pull request #${number}: ${title}` });
  await notifyUsers(access.repository.watchers, { actor: req.user._id, type: "pull_request_created", message: `A pull request was opened in ${access.repository.name}.`, targetType: "pull_request", targetId: pullRequest._id });
  res.status(201).json({ success: true, pullRequest });
}));

router.post("/:repositoryId/pulls/:pullId/reviews", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const pullRequest = await PullRequest.findOne({ _id: req.params.pullId, repository: access.repository._id });
  if (!pullRequest || pullRequest.state !== "open") return res.status(404).json({ success: false, message: "Open pull request not found." });
  if (String(pullRequest.author) === String(req.user._id)) return res.status(400).json({ success: false, message: "You cannot review your own pull request." });
  const state = req.body.state;
  if (!["approved", "changes_requested", "commented"].includes(state)) return res.status(400).json({ success: false, message: "Choose approve, request changes, or comment." });
  pullRequest.reviews.push({ reviewer: req.user._id, state, body: String(req.body.body || "").slice(0, 10000) });
  await pullRequest.save();
  await notifyUsers([pullRequest.author], { actor: req.user._id, type: "pull_request_review", message: `Your pull request #${pullRequest.number} received a review.`, targetType: "pull_request", targetId: pullRequest._id });
  await Activity.create({ user: req.user._id, repository: access.repository._id, repositoryName: access.repository.name, type: "pull_request_reviewed", summary: `${state.replace("_", " ")} pull request #${pullRequest.number}` });
  res.status(201).json({ success: true, reviews: pullRequest.reviews });
}));

router.post("/:repositoryId/pulls/:pullId/comments", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id);
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const pullRequest = await PullRequest.findOne({ _id: req.params.pullId, repository: access.repository._id });
  if (!pullRequest) return res.status(404).json({ success: false, message: "Pull request not found." });
  const body = String(req.body.body || "").trim();
  if (!body || body.length > 10000) return res.status(400).json({ success: false, message: "Comment must be between 1 and 10,000 characters." });
  pullRequest.comments.push({ author: req.user._id, body, filePath: String(req.body.filePath || "").slice(0, 500), line: Number(req.body.line) || undefined });
  await pullRequest.save();
  await notifyUsers([pullRequest.author], { actor: req.user._id, type: "pull_request_comment", message: `New comment on pull request #${pullRequest.number}.`, targetType: "pull_request", targetId: pullRequest._id });
  res.status(201).json({ success: true, comments: pullRequest.comments });
}));

router.post("/:repositoryId/pulls/:pullId/merge", wrap(async (req, res) => {
  const access = await accessibleRepository(req.params.repositoryId, req.user._id, { write: true });
  if (access.error) return res.status(access.status).json({ success: false, message: access.error });
  const pullRequest = await PullRequest.findOne({ _id: req.params.pullId, repository: access.repository._id });
  if (!pullRequest || pullRequest.state !== "open") return res.status(404).json({ success: false, message: "Open pull request not found." });
  const latestReview = pullRequest.reviews.at(-1);
  if (latestReview?.state === "changes_requested" && !req.body.overrideReview) return res.status(409).json({ success: false, message: "Changes were requested. Resolve the review before merging." });
  const directory = repositoryPath(access.repository.id);
  const status = await git(directory, ["status", "--porcelain"]);
  if (status.stdout) return res.status(409).json({ success: false, message: "Commit or discard working tree changes before merging." });
  const current = await git(directory, ["branch", "--show-current"]);
  if (current.stdout !== pullRequest.baseBranch) await git(directory, ["switch", pullRequest.baseBranch]);
  try {
    await git(directory, ["merge", "--no-edit", pullRequest.headBranch]);
  } catch (error) {
    const conflicts = await gitOrNull(directory, ["diff", "--name-only", "--diff-filter=U"]);
    if (conflicts?.stdout) return res.status(409).json({ success: false, message: "Resolve merge conflicts in the repository before merging this pull request.", conflicts: conflicts.stdout.split("\n") });
    throw error;
  }
  const commit = await git(directory, ["rev-parse", "HEAD"]);
  pullRequest.state = "merged";
  pullRequest.mergeCommit = commit.stdout;
  await pullRequest.save();
  access.repository.updatedAt = new Date();
  await access.repository.save();
  await notifyUsers([pullRequest.author], { actor: req.user._id, type: "pull_request_merged", message: `Pull request #${pullRequest.number} was merged.`, targetType: "pull_request", targetId: pullRequest._id });
  await Activity.create({ user: req.user._id, repository: access.repository._id, repositoryName: access.repository.name, type: "pull_request_merged", summary: `Merged pull request #${pullRequest.number}` });
  res.json({ success: true, pullRequest, mergeCommit: commit.stdout });
}));

module.exports = router;
