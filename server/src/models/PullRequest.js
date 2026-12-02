const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema({ reviewer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, state: { type: String, enum: ["approved", "changes_requested", "commented"], required: true }, body: { type: String, maxlength: 10000, default: "" }, createdAt: { type: Date, default: Date.now } });
const commentSchema = new mongoose.Schema({ author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, body: { type: String, required: true, maxlength: 10000 }, filePath: { type: String, default: "" }, line: Number, createdAt: { type: Date, default: Date.now } });
const pullRequestSchema = new mongoose.Schema({
  repository: { type: mongoose.Schema.Types.ObjectId, ref: "Repository", required: true, index: true },
  number: { type: Number, required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  body: { type: String, trim: true, maxlength: 20000, default: "" },
  headBranch: { type: String, required: true },
  baseBranch: { type: String, required: true },
  state: { type: String, enum: ["open", "closed", "merged"], default: "open", index: true },
  reviews: [reviewSchema],
  comments: [commentSchema],
  mergeCommit: { type: String, default: "" },
}, { timestamps: true });
pullRequestSchema.index({ repository: 1, number: 1 }, { unique: true });
module.exports = mongoose.model("PullRequest", pullRequestSchema);
