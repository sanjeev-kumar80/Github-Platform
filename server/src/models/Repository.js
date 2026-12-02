const mongoose = require("mongoose");

const repositorySchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 350, default: "" },
  visibility: { type: String, enum: ["public", "private"], default: "public" },
  archived: { type: Boolean, default: false },
  stars: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  watchers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  forksCount: { type: Number, default: 0 },
  forkedFrom: { type: mongoose.Schema.Types.ObjectId, ref: "Repository", default: null },
  collaborators: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, permission: { type: String, enum: ["read", "write", "admin"], default: "read" }, addedAt: { type: Date, default: Date.now } }],
  organization: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", default: null },
  defaultBranch: { type: String, default: "main" },
  initialized: { type: Boolean, default: true },
}, { timestamps: true });

repositorySchema.index({ owner: 1, name: 1 }, { unique: true });
repositorySchema.index({ visibility: 1, updatedAt: -1 });

module.exports = mongoose.model("Repository", repositorySchema);
