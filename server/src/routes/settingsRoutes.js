const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const PersonalAccessToken = require("../models/PersonalAccessToken");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

router.get("/", wrap(async (req, res) => {
  const user = await User.findById(req.user._id);
  const tokens = await PersonalAccessToken.find({ user: user._id, revokedAt: null }).select("name prefix scopes expiresAt lastUsedAt createdAt").sort({ createdAt: -1 });
  res.json({ success: true, settings: { name: user.name, username: user.username || "", email: user.email, profileVisibility: user.profileVisibility, showActivity: user.showActivity, notificationPreferences: user.notificationPreferences, sshKeys: user.sshKeys.map((key) => ({ id: key.id, label: key.label, fingerprint: key.fingerprint, createdAt: key.createdAt })), tokens, sessionVersion: user.sessionVersion } });
}));

router.post("/password", wrap(async (req, res) => {
  const user = await User.findById(req.user._id).select("+passwordHash");
  const currentPassword = String(req.body.currentPassword || "");
  const newPassword = String(req.body.newPassword || "");
  if (!user.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))) return res.status(401).json({ success: false, message: "Current password is incorrect." });
  if (newPassword.length < 8 || newPassword.length > 128) return res.status(400).json({ success: false, message: "New password must be 8–128 characters." });
  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.sessionVersion += 1;
  await user.save();
  res.clearCookie("devspace_session", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: process.env.COOKIE_SAME_SITE || "lax", path: "/" });
  res.json({ success: true, message: "Password changed. Sign in again on your devices." });
}));

router.post("/ssh-keys", wrap(async (req, res) => {
  const label = String(req.body.label || "").trim();
  const publicKey = String(req.body.publicKey || "").trim();
  if (label.length < 2 || label.length > 60) return res.status(400).json({ success: false, message: "Key label must be 2–60 characters." });
  if (publicKey.length > 8192 || !/^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp256|sk-ssh-ed25519@openssh\.com)\s+[A-Za-z0-9+/=]+/.test(publicKey)) return res.status(400).json({ success: false, message: "Paste a valid OpenSSH public key. Never add a private key here." });
  const fingerprint = `SHA256:${crypto.createHash("sha256").update(publicKey).digest("base64").replace(/=+$/, "")}`;
  const user = await User.findById(req.user._id);
  if (user.sshKeys.some((key) => key.fingerprint === fingerprint)) return res.status(409).json({ success: false, message: "That SSH key is already on your account." });
  user.sshKeys.push({ label, publicKey, fingerprint });
  await user.save();
  const key = user.sshKeys.at(-1);
  res.status(201).json({ success: true, key: { id: key.id, label: key.label, fingerprint: key.fingerprint, createdAt: key.createdAt } });
}));

router.delete("/ssh-keys/:keyId", wrap(async (req, res) => {
  const user = await User.findById(req.user._id);
  user.sshKeys = user.sshKeys.filter((key) => key.id !== req.params.keyId);
  await user.save();
  res.json({ success: true, message: "SSH key removed." });
}));

router.post("/tokens", wrap(async (req, res) => {
  const name = String(req.body.name || "").trim();
  if (name.length < 2 || name.length > 80) return res.status(400).json({ success: false, message: "Token name must be 2–80 characters." });
  const token = `dvs_${crypto.randomBytes(32).toString("hex")}`;
  const scopes = Array.isArray(req.body.scopes) ? [...new Set(req.body.scopes)].filter((scope) => ["repo:read", "repo:write", "profile:read"].includes(scope)) : ["repo:read"];
  const expiresInDays = Math.min(Math.max(Number(req.body.expiresInDays) || 90, 1), 365);
  const accessToken = await PersonalAccessToken.create({ user: req.user._id, name, tokenHash: crypto.createHash("sha256").update(token).digest("hex"), prefix: token.slice(0, 12), scopes, expiresAt: new Date(Date.now() + expiresInDays * 86400000) });
  res.status(201).json({ success: true, token, record: { id: accessToken.id, name, prefix: accessToken.prefix, scopes, expiresAt: accessToken.expiresAt } });
}));

router.delete("/tokens/:tokenId", wrap(async (req, res) => {
  const token = await PersonalAccessToken.findOneAndUpdate({ _id: req.params.tokenId, user: req.user._id, revokedAt: null }, { $set: { revokedAt: new Date() } }, { new: true });
  if (!token) return res.status(404).json({ success: false, message: "Active token not found." });
  res.json({ success: true, message: "Token revoked." });
}));

router.patch("/notifications", wrap(async (req, res) => {
  const allowed = ["issues", "pullRequests", "discussions", "mentions", "email"];
  const updates = {};
  for (const key of allowed) if (typeof req.body[key] === "boolean") updates[`notificationPreferences.${key}`] = req.body[key];
  const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { new: true });
  res.json({ success: true, preferences: user.notificationPreferences });
}));

router.post("/sessions/revoke-all", wrap(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { sessionVersion: 1 } });
  res.clearCookie("devspace_session", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: process.env.COOKIE_SAME_SITE || "lax", path: "/" });
  res.json({ success: true, message: "All sessions were signed out." });
}));

module.exports = router;
