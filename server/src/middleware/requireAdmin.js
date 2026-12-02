module.exports = function requireAdmin(req, res, next) {
  const allowlist = String(process.env.ADMIN_EMAILS || "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (req.user?.role === "admin" || allowlist.includes(req.user?.email?.toLowerCase())) return next();
  return res.status(403).json({ success: false, message: "Admin access is required." });
};
