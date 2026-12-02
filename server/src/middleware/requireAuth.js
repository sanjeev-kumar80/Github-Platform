const jwt = require("jsonwebtoken");
const User = require("../models/User");

module.exports = async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.devspace_session;
    if (!token) return res.status(401).json({ success: false, message: "Sign in to continue." });

    const payload = jwt.verify(token, process.env.AUTH_JWT_SECRET);
    const user = await User.findById(payload.sub).select("name email isEmailVerified");
    if (!user || !user.isEmailVerified) {
      return res.status(401).json({ success: false, message: "Your session is no longer valid." });
    }

    req.user = user;
    next();
  } catch {
    res.clearCookie("devspace_session", cookieOptions());
    return res.status(401).json({ success: false, message: "Please sign in again." });
  }
};

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" || process.env.COOKIE_SAME_SITE === "none",
    sameSite: process.env.COOKIE_SAME_SITE || "lax",
    path: "/",
  };
}
