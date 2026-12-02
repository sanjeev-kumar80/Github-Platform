const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const requireAuth = require("../middleware/requireAuth");
const { sendAuthEmail } = require("../utils/authEmail");

const router = express.Router();
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CODE_TTL_MS = 15 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
const rateBuckets = new Map();
const normalizeEmail = (email) => String(email || "").trim().toLowerCase();
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" || process.env.COOKIE_SAME_SITE === "none",
  sameSite: process.env.COOKIE_SAME_SITE || "lax",
  path: "/",
  maxAge: SESSION_TTL_MS,
});
const clearCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" || process.env.COOKIE_SAME_SITE === "none",
  sameSite: process.env.COOKIE_SAME_SITE || "lax",
  path: "/",
});
const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email, isEmailVerified: user.isEmailVerified });
const makeCode = () => crypto.randomInt(100000, 1000000).toString();
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
function rateLimit(maxAttempts, windowMs = 15 * 60 * 1000) {
  return (req, res, next) => {
    const key = `${req.ip || req.socket.remoteAddress}:${req.path}`;
    const now = Date.now();
    let bucket = rateBuckets.get(key);
    if (!bucket || now - bucket.startedAt >= windowMs) {
      bucket = { startedAt: now, attempts: 0 };
      rateBuckets.set(key, bucket);
    }
    if (bucket.attempts >= maxAttempts) return res.status(429).json({ success: false, message: "Too many attempts. Please wait a little and try again." });
    bucket.attempts += 1;
    if (rateBuckets.size > 5000) {
      for (const [bucketKey, value] of rateBuckets) if (now - value.startedAt >= windowMs) rateBuckets.delete(bucketKey);
    }
    next();
  };
}

router.post("/register", rateLimit(8), asyncRoute(async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");
  if (name.length < 2 || name.length > 80) return res.status(400).json({ success: false, message: "Name must be between 2 and 80 characters." });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ success: false, message: "Enter a valid email address." });
  if (password.length < 8 || password.length > 128) return res.status(400).json({ success: false, message: "Password must be between 8 and 128 characters." });
  if (await User.exists({ email })) return res.status(409).json({ success: false, message: "An account with this email already exists. Try signing in." });

  const code = makeCode();
  const user = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    emailVerificationHash: hashToken(code),
    emailVerificationExpires: new Date(Date.now() + CODE_TTL_MS),
  });

  try {
    await sendAuthEmail({
      to: email,
      subject: "Your DevSpace verification code",
      text: `Hi ${name},\n\nYour verification code is ${code}. It expires in 15 minutes.`,
      html: `<p>Hi ${escapeHtml(name)},</p><p>Your DevSpace verification code is <strong>${code}</strong>.</p><p>It expires in 15 minutes.</p>`,
    });
  } catch (error) {
    await User.deleteOne({ _id: user._id });
    throw error;
  }

  const response = { success: true, message: "Account created. Check your email for the verification code.", email: user.email };
  if (process.env.NODE_ENV !== "production" && process.env.DEV_SHOW_AUTH_CODES === "true") response.devCode = code;
  res.status(201).json(response);
}));

router.post("/login", rateLimit(10), asyncRoute(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ success: false, message: "Email or password is incorrect." });
  }
  if (!user.isEmailVerified) return res.status(403).json({ success: false, code: "EMAIL_NOT_VERIFIED", message: "Verify your email before signing in.", email: user.email });
  if (!process.env.AUTH_JWT_SECRET) return res.status(503).json({ success: false, message: "Authentication is not configured on the server." });

  if (user.isSuspended) return res.status(403).json({ success: false, message: "This account is suspended." });
  const token = jwt.sign({ sub: user.id, version: user.sessionVersion || 0 }, process.env.AUTH_JWT_SECRET, { expiresIn: "7d" });
  res.cookie("devspace_session", token, cookieOptions());
  res.json({ success: true, user: publicUser(user) });
}));

router.post("/logout", (req, res) => {
  res.clearCookie("devspace_session", clearCookieOptions());
  res.json({ success: true, message: "You are signed out." });
});

router.get("/me", requireAuth, (req, res) => res.json({ success: true, user: publicUser(req.user) }));

router.post("/verify-email", rateLimit(10), asyncRoute(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const code = String(req.body.code || "").trim();
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ success: false, message: "Enter the 6-digit verification code." });
  const user = await User.findOne({ email }).select("+emailVerificationHash +emailVerificationExpires");
  if (!user || user.isEmailVerified || user.emailVerificationExpires < new Date() || user.emailVerificationHash !== hashToken(code)) {
    return res.status(400).json({ success: false, message: "That code is invalid or has expired. Request a new one and try again." });
  }
  user.isEmailVerified = true;
  user.emailVerificationHash = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();
  res.json({ success: true, message: "Email verified. You can now sign in." });
}));

router.post("/resend-verification", rateLimit(5), asyncRoute(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const genericMessage = "If an unverified account exists for that email, a new code has been sent.";
  const user = await User.findOne({ email }).select("+emailVerificationHash +emailVerificationExpires");
  if (!user || user.isEmailVerified) return res.json({ success: true, message: genericMessage });
  const code = makeCode();
  user.emailVerificationHash = hashToken(code);
  user.emailVerificationExpires = new Date(Date.now() + CODE_TTL_MS);
  await user.save();
  await sendAuthEmail({ to: email, subject: "Your DevSpace verification code", text: `Your new verification code is ${code}. It expires in 15 minutes.`, html: `<p>Your new verification code is <strong>${code}</strong>.</p><p>It expires in 15 minutes.</p>` });
  const response = { success: true, message: genericMessage };
  if (process.env.NODE_ENV !== "production" && process.env.DEV_SHOW_AUTH_CODES === "true") response.devCode = code;
  res.json(response);
}));

router.post("/forgot-password", rateLimit(5), asyncRoute(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const genericMessage = "If an account exists for that email, password reset instructions have been sent.";
  const user = await User.findOne({ email });
  if (!user) return res.json({ success: true, message: genericMessage });

  const token = crypto.randomBytes(32).toString("hex");
  user.passwordResetHash = hashToken(token);
  user.passwordResetExpires = new Date(Date.now() + RESET_TTL_MS);
  await user.save();
  const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
  const resetUrl = `${clientUrl}/reset-password?token=${encodeURIComponent(token)}`;
  await sendAuthEmail({ to: email, subject: "Reset your DevSpace password", text: `Use this link within 30 minutes to reset your password:\n${resetUrl}`, html: `<p>Use this link within 30 minutes to reset your password:</p><p><a href="${resetUrl}">Reset password</a></p>` });
  const response = { success: true, message: genericMessage };
  if (process.env.NODE_ENV !== "production" && process.env.DEV_SHOW_AUTH_CODES === "true") response.devResetUrl = resetUrl;
  res.json(response);
}));

router.post("/reset-password", rateLimit(8), asyncRoute(async (req, res) => {
  const token = String(req.body.token || "");
  const password = String(req.body.password || "");
  if (!/^[a-f\d]{64}$/i.test(token)) return res.status(400).json({ success: false, message: "This reset link is invalid or has expired." });
  if (password.length < 8 || password.length > 128) return res.status(400).json({ success: false, message: "Password must be between 8 and 128 characters." });
  const user = await User.findOne({ passwordResetHash: hashToken(token), passwordResetExpires: { $gt: new Date() } }).select("+passwordHash +passwordResetHash +passwordResetExpires");
  if (!user) return res.status(400).json({ success: false, message: "This reset link is invalid or has expired." });
  user.passwordHash = await bcrypt.hash(password, 12);
  user.sessionVersion = (user.sessionVersion || 0) + 1;
  user.passwordResetHash = undefined;
  user.passwordResetExpires = undefined;
  await user.save();
  res.json({ success: true, message: "Password updated. You can now sign in." });
}));

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

module.exports = router;
