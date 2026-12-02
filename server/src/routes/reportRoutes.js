const express = require("express");
const mongoose = require("mongoose");
const Report = require("../models/Report");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

router.post("/", async (req, res, next) => {
  try {
    const { targetType, targetId, reason } = req.body;
    if (!["user", "repository", "issue", "discussion"].includes(targetType) || !mongoose.isValidObjectId(targetId)) return res.status(400).json({ success: false, message: "Choose a valid item to report." });
    if (!["spam", "abuse", "malware", "copyright", "other"].includes(reason)) return res.status(400).json({ success: false, message: "Choose a report reason." });
    const existing = await Report.findOne({ reporter: req.user._id, targetType, targetId, status: { $in: ["open", "reviewing"] } });
    if (existing) return res.status(409).json({ success: false, message: "You already reported this item." });
    const report = await Report.create({ reporter: req.user._id, targetType, targetId, reason, details: String(req.body.details || "").slice(0, 2000) });
    res.status(201).json({ success: true, report: { id: report.id, status: report.status } });
  } catch (error) { next(error); }
});

module.exports = router;
