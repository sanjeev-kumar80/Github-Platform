const express = require("express");
const Notification = require("../models/Notification");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

router.get("/", wrap(async (req, res) => {
  const notifications = await Notification.find({ recipient: req.user._id }).populate("actor", "name username").sort({ createdAt: -1 }).limit(100);
  const unread = await Notification.countDocuments({ recipient: req.user._id, readAt: null });
  res.json({ success: true, notifications, unread });
}));

router.patch("/:notificationId/read", wrap(async (req, res) => {
  const notification = await Notification.findOneAndUpdate({ _id: req.params.notificationId, recipient: req.user._id }, { $set: { readAt: new Date() } }, { new: true });
  if (!notification) return res.status(404).json({ success: false, message: "Notification not found." });
  res.json({ success: true, notification });
}));

router.patch("/read-all", wrap(async (req, res) => {
  const result = await Notification.updateMany({ recipient: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
  res.json({ success: true, markedRead: result.modifiedCount });
}));

module.exports = router;
