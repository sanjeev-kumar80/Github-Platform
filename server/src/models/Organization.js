const mongoose = require("mongoose");

const memberSchema = new mongoose.Schema({ user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, role: { type: String, enum: ["owner", "admin", "member"], default: "member" }, joinedAt: { type: Date, default: Date.now } });
const teamSchema = new mongoose.Schema({ name: { type: String, required: true, trim: true, maxlength: 80 }, members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }], repositoryAccess: [{ type: mongoose.Schema.Types.ObjectId, ref: "Repository" }] });
const organizationSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  slug: { type: String, required: true, lowercase: true, trim: true, unique: true, match: /^[a-z0-9-]+$/ },
  description: { type: String, maxlength: 300, default: "" },
  members: [memberSchema],
  teams: [teamSchema],
  invitations: [{ email: { type: String, lowercase: true, trim: true }, role: { type: String, enum: ["admin", "member"], default: "member" }, tokenHash: String, expiresAt: Date }],
}, { timestamps: true });
module.exports = mongoose.model("Organization", organizationSchema);
