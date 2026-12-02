const mongoose = require("mongoose");

const activitySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  repository: { type: mongoose.Schema.Types.ObjectId, ref: "Repository", default: null },
  repositoryName: { type: String, default: "" },
  type: { type: String, required: true, enum: ["repository_created", "repository_forked", "repository_starred", "repository_watched", "repository_archived", "repository_transferred", "file_created", "file_updated", "file_deleted", "commit_created", "branch_created", "branch_merged", "issue_created", "pull_request_created", "pull_request_reviewed", "pull_request_merged", "discussion_created"] },
  summary: { type: String, required: true, maxlength: 220 },
  details: { type: String, default: "", maxlength: 500 },
}, { timestamps: true });

activitySchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("Activity", activitySchema);
