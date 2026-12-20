// ================================
// REPORT ROUTES
// ================================
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Report = require('../models/Report');
const User = require('../models/User');
const { optionalAuth } = require('../middleware/auth');

const REPORT_REASONS = ['spam', 'harassment', 'inappropriate', 'hate_speech', 'other'];

// POST /api/reports — guest ও report করতে পারবে
router.post('/', optionalAuth, async (req, res) => {
  try {
    const { reportedUserId, reason, description, reportedMessage } = req.body || {};

    if (!reportedUserId || !reason) {
      return res.status(400).json({ message: 'Missing required fields' });
    }
    if (!REPORT_REASONS.includes(reason)) {
      return res.status(400).json({ message: 'Invalid report reason' });
    }
    if (!mongoose.isValidObjectId(reportedUserId)) {
      return res.status(400).json({ message: 'Invalid reported user' });
    }

    // Guest হলে reporter null থাকবে
    if (req.user && reportedUserId === req.user._id.toString()) {
      return res.status(400).json({ message: "You can't report yourself" });
    }

    const reportedUser = await User.findById(reportedUserId).select('_id');
    if (!reportedUser) {
      return res.status(404).json({ message: 'Reported user not found' });
    }

    if (description !== undefined && typeof description !== 'string') {
      return res.status(400).json({ message: 'Invalid description' });
    }
    if (reportedMessage !== undefined && typeof reportedMessage !== 'string') {
      return res.status(400).json({ message: 'Invalid reported message' });
    }

    await Report.create({
      reporter: req.user?._id || null,
      reported: reportedUserId,
      reason,
      description: (description || '').slice(0, 500),
      reportedMessage: (reportedMessage || '').slice(0, 500),
    });

    res.json({ message: 'Report submitted. Thank you for keeping Otaku Chat safe!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit report' });
  }
});

module.exports = router;
