const express = require("express");
const User = require("../models/User");
const Repository = require("../models/Repository");
const Activity = require("../models/Activity");
const Notification = require("../models/Notification");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const publicUser = (user, viewerId) => ({
  id: user.id,
  username: user.username || user.id,
  name: user.name,
  bio: user.bio || "",
  website: user.website || "",
  skills: user.skills || [],
  followerCount: user.followers?.length || 0,
  followingCount: user.following?.length || 0,
  isFollowing: user.followers?.some((id) => String(id) === String(viewerId)) || false,
});

router.get("/me", wrap(async (req, res) => {
  const [repos, recentActivity] = await Promise.all([
    Repository.find({ owner: req.user._id, visibility: "public" }).sort({ updatedAt: -1 }).limit(8).select("name description visibility stars forksCount updatedAt"),
    req.user.showActivity ? Activity.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(15).select("type summary repositoryName createdAt") : [],
  ]);
  res.json({ success: true, profile: { ...publicUser(req.user, req.user._id), email: req.user.email, profileVisibility: req.user.profileVisibility, showActivity: req.user.showActivity, repositories: repos, activity: recentActivity } });
}));

router.patch("/me", wrap(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (typeof req.body.name === "string") {
    const name = req.body.name.trim();
    if (name.length < 2 || name.length > 80) return res.status(400).json({ success: false, message: "Name must be 2–80 characters." });
    user.name = name;
  }
  if (typeof req.body.username === "string") {
    const username = req.body.username.trim().toLowerCase();
    if (!/^[a-z0-9-]{3,30}$/.test(username)) return res.status(400).json({ success: false, message: "Username must be 3–30 letters, numbers, or hyphens." });
    if (await User.exists({ username, _id: { $ne: user._id } })) return res.status(409).json({ success: false, message: "That username is already taken." });
    user.username = username;
  }
  if (typeof req.body.bio === "string") user.bio = req.body.bio.trim().slice(0, 300);
  if (typeof req.body.website === "string") {
    const website = req.body.website.trim();
    if (website && !/^https?:\/\//i.test(website)) return res.status(400).json({ success: false, message: "Website must start with http:// or https://." });
    user.website = website.slice(0, 180);
  }
  if (Array.isArray(req.body.skills)) user.skills = [...new Set(req.body.skills.map((skill) => String(skill).trim()).filter(Boolean))].slice(0, 20).map((skill) => skill.slice(0, 40));
  if (["public", "private"].includes(req.body.profileVisibility)) user.profileVisibility = req.body.profileVisibility;
  if (typeof req.body.showActivity === "boolean") user.showActivity = req.body.showActivity;
  await user.save();
  res.json({ success: true, profile: publicUser(user, user._id) });
}));

router.get("/:username", wrap(async (req, res) => {
  const user = await User.findOne({ username: String(req.params.username).toLowerCase() }) || (req.params.username.match(/^[a-f\d]{24}$/i) ? await User.findById(req.params.username) : null);
  if (!user || (user.profileVisibility === "private" && String(user._id) !== String(req.user._id))) return res.status(404).json({ success: false, message: "Profile not found." });
  const [repositories, activity] = await Promise.all([
    Repository.find({ owner: user._id, visibility: "public" }).sort({ updatedAt: -1 }).limit(30),
    user.showActivity ? Activity.find({ user: user._id }).sort({ createdAt: -1 }).limit(30).select("type summary repositoryName createdAt") : [],
  ]);
  res.json({ success: true, profile: publicUser(user, req.user._id), repositories, activity });
}));

router.post("/:username/follow", wrap(async (req, res) => {
  const target = await User.findOne({ username: String(req.params.username).toLowerCase() });
  if (!target || target.isSuspended) return res.status(404).json({ success: false, message: "Profile not found." });
  if (String(target._id) === String(req.user._id)) return res.status(400).json({ success: false, message: "You cannot follow your own account." });
  const alreadyFollowing = target.followers.some((id) => String(id) === String(req.user._id));
  if (alreadyFollowing) {
    target.followers = target.followers.filter((id) => String(id) !== String(req.user._id));
    await User.updateOne({ _id: req.user._id }, { $pull: { following: target._id } });
  } else {
    target.followers.push(req.user._id);
    await User.updateOne({ _id: req.user._id }, { $addToSet: { following: target._id } });
    await Notification.create({ recipient: target._id, actor: req.user._id, type: "new_follower", message: `${req.user.name} started following you.`, targetType: "user", targetId: req.user._id });
  }
  await target.save();
  res.json({ success: true, following: !alreadyFollowing, followerCount: target.followers.length });
}));

module.exports = router;
