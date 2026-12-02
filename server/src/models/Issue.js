const mongoose = require("mongoose");

const commentSchema = new mongoose.Schema({ author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, body: { type: String, required: true, maxlength: 10000 }, createdAt: { type: Date, default: Date.now } }, { _id: true });
const issueSchema = new mongoose.Schema({
  repository: { type: mongoose.Schema.Types.ObjectId, ref: "Repository", required: true, index: true },
  number: { type: Number, required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  body: { type: String, trim: true, maxlength: 20000, default: "" },
  state: { type: String, enum: ["open", "closed"], default: "open", index: true },
  kind: { type: String, enum: ["issue", "bug"], default: "issue" },
  labels: [{ type: String, trim: true, maxlength: 40 }],
  milestone: { type: String, trim: true, maxlength: 100, default: "" },
  assignees: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  comments: [commentSchema],
}, { timestamps: true });
issueSchema.index({ repository: 1, number: 1 }, { unique: true });
issueSchema.index({ repository: 1, state: 1, updatedAt: -1 });
module.exports = mongoose.model("Issue", issueSchema);
