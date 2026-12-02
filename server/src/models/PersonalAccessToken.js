const mongoose = require("mongoose");

const personalAccessTokenSchema = new mongoose.Schema({ user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true }, name: { type: String, required: true, maxlength: 80 }, tokenHash: { type: String, required: true, unique: true, select: false }, prefix: { type: String, required: true }, scopes: [{ type: String, enum: ["repo:read", "repo:write", "profile:read"] }], expiresAt: Date, lastUsedAt: Date, revokedAt: Date }, { timestamps: true });
module.exports = mongoose.model("PersonalAccessToken", personalAccessTokenSchema);
