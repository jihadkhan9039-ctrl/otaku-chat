// ================================
// REPORT ROUTES
// ================================
const express = require('express');
const router = express.Router();
const Report = require('../models/Report');
const { protect } = require('../middleware/auth');

// POST /api/reports - Submit a report
router.post('/', protect, async (req, res) => {
  try {
    const { reportedUserId, reason, description } = req.body;
    
    if (!reportedUserId || !reason) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    if (reportedUserId === req.user._id.toString()) {
      return res.status(400).json({ message: "You can't report yourself" });
    }

    await Report.create({
      reporter: req.user._id,
      reported: reportedUserId,
      reason,
      description: description || '',
    });

    res.json({ message: 'Report submitted. Thank you for keeping Otaku Chat safe!' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit report' });
  }
});

module.exports = router;
