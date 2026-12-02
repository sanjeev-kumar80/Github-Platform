const mongoose = require("mongoose");

const replySchema = new mongoose.Schema({ author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, body: { type: String, required: true, maxlength: 10000 }, createdAt: { type: Date, default: Date.now } });
const discussionSchema = new mongoose.Schema({
  repository: { type: mongoose.Schema.Types.ObjectId, ref: "Repository", required: true, index: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  body: { type: String, required: true, maxlength: 20000 },
  category: { type: String, enum: ["general", "ideas", "help", "announcements"], default: "general" },
  comments: [replySchema],
  closed: { type: Boolean, default: false },
}, { timestamps: true });
module.exports = mongoose.model("Discussion", discussionSchema);
