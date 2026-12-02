const express = require("express");
const Activity = require("../models/Activity");
const Repository = require("../models/Repository");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
router.use(requireAuth);

router.get("/overview", async (req, res, next) => {
  try {
    const userId = req.user._id;
    const repositories = await Repository.find({ owner: userId }).sort({ updatedAt: -1 }).limit(6).lean();
    const allCounts = await Repository.aggregate([
      { $match: { owner: userId } },
      { $group: { _id: null, repositories: { $sum: 1 }, stars: { $sum: { $size: "$stars" } }, forks: { $sum: "$forksCount" } } },
    ]);
    const activityCutoff = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
    const contributionTypes = ["repository_created", "repository_forked", "file_created", "file_updated", "commit_created", "branch_created", "branch_merged"];
    const [contributions, recentActivity, commitCount] = await Promise.all([
      Activity.aggregate([
        { $match: { user: userId, type: { $in: contributionTypes }, createdAt: { $gte: activityCutoff } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Activity.find({ user: userId }).sort({ createdAt: -1 }).limit(10).lean(),
      Activity.countDocuments({ user: userId, type: "commit_created" }),
    ]);
    const stats = allCounts[0] || { repositories: 0, stars: 0, forks: 0 };
    res.json({
      success: true,
      user: { id: req.user.id, name: req.user.name, email: req.user.email },
      stats: { repositories: stats.repositories, stars: stats.stars, forks: stats.forks, commits: commitCount },
      repositories,
      activity: recentActivity,
      contributions: contributions.map(({ _id, count }) => ({ date: _id, count })),
      contributionTotal: contributions.reduce((total, item) => total + item.count, 0),
    });
  } catch (error) { next(error); }
});

module.exports = router;
