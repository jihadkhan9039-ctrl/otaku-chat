// ================================
// REPORT ROUTES
// ================================
const express = require('express');
const router = express.Router();
const Report = require('../models/Report');
const { optionalAuth } = require('../middleware/auth');

// POST /api/reports — guest ও report করতে পারবে
router.post('/', optionalAuth, async (req, res) => {
  try {
    const { reportedUserId, reason, description, reportedMessage } = req.body;

    if (!reportedUserId || !reason) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    // Guest হলে reporter null থাকবে
    if (req.user && reportedUserId === req.user._id.toString()) {
      return res.status(400).json({ message: "You can't report yourself" });
    }

    await Report.create({
      reporter: req.user?._id || null,
      reported: reportedUserId,
      reason,
      description: description || '',
      reportedMessage: reportedMessage || '',
    });

    res.json({ message: 'Report submitted. Thank you for keeping Otaku Chat safe!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit report' });
  }
});

module.exports = router;
