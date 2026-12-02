const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const PersonalAccessToken = require("../models/PersonalAccessToken");

module.exports = async function requireAuth(req, res, next) {
  try {
    const bearer = req.get("authorization")?.match(/^Bearer\s+(dvs_[a-f\d]{64})$/i)?.[1];
    if (bearer) {
      const tokenHash = crypto.createHash("sha256").update(bearer).digest("hex");
      const accessToken = await PersonalAccessToken.findOne({ tokenHash, revokedAt: null, expiresAt: { $gt: new Date() } }).select("+tokenHash user scopes");
      if (!accessToken) return res.status(401).json({ success: false, message: "Personal access token is invalid or expired." });
      const originalUrl = req.originalUrl || "";
      const isProfileRead = originalUrl.startsWith("/api/profile/") && req.method === "GET";
      const isDeveloperApi = originalUrl.startsWith("/api/repositories/") || originalUrl.startsWith("/api/search");
      const requiredScope = isProfileRead ? "profile:read" : req.method === "GET" ? "repo:read" : "repo:write";
      if ((!isProfileRead && !isDeveloperApi) || !accessToken.scopes.includes(requiredScope)) {
        return res.status(403).json({ success: false, message: `This token needs the ${requiredScope} scope for that action.` });
      }
      const user = await User.findById(accessToken.user).select("name username email isEmailVerified role isSuspended sessionVersion");
      if (!user || !user.isEmailVerified || user.isSuspended) return res.status(401).json({ success: false, message: "Personal access token owner is not active." });
      accessToken.lastUsedAt = new Date();
      await accessToken.save();
      req.user = user;
      req.authTokenScopes = accessToken.scopes;
      return next();
    }

    const token = req.cookies?.devspace_session;
    if (!token) return res.status(401).json({ success: false, message: "Sign in to continue." });

    const payload = jwt.verify(token, process.env.AUTH_JWT_SECRET);
    const user = await User.findById(payload.sub).select("name username email isEmailVerified role isSuspended sessionVersion");
    if (!user || !user.isEmailVerified) {
      return res.status(401).json({ success: false, message: "Your session is no longer valid." });
    }
    if (user.isSuspended) return res.status(403).json({ success: false, message: "This account is suspended." });
    if (payload.version !== user.sessionVersion) return res.status(401).json({ success: false, message: "Please sign in again." });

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
