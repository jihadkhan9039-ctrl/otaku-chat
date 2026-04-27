// ================================
// PAYMENT ROUTES
// ================================
const express = require('express');
const router = express.Router();
const PaymentRequest = require('../models/PaymentRequest');
const PremiumPlan = require('../models/PremiumPlan');
const { protect } = require('../middleware/auth');

// ─── Get active premium plans ─────────────────────────────
// GET /api/payment/plans
router.get('/plans', async (req, res) => {
  try {
    const plans = await PremiumPlan.find({ isActive: true });
    res.json(plans);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load plans' });
  }
});

// ─── Submit payment request ───────────────────────────────
// POST /api/payment/request
router.post('/request', protect, async (req, res) => {
  try {
    const { requestType, whatsappTxId, userNote } = req.body;

    // Define what user gets based on request type
    const grantMap = {
      premium_7days: { grantPremiumDays: 7, amountTaka: 15, grantStones: 0 },
      premium_30days: { grantPremiumDays: 30, amountTaka: 50, grantStones: 0 },
      stones_pack: { grantPremiumDays: 0, amountTaka: 20, grantStones: 100 },
    };

    const grant = grantMap[requestType];
    if (!grant) return res.status(400).json({ message: 'Invalid request type' });

    const request = await PaymentRequest.create({
      user: req.user._id,
      requestType,
      amountTaka: grant.amountTaka,
      grantStones: grant.grantStones,
      grantPremiumDays: grant.grantPremiumDays,
      whatsappTxId: whatsappTxId || '',
      userNote: userNote || '',
    });

    res.json({ 
      message: 'Payment request submitted! Admin will verify and credit your account.',
      requestId: request._id,
      whatsappNumber: process.env.WHATSAPP_NUMBER
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit request' });
  }
});

// ─── Get user's payment requests ─────────────────────────
// GET /api/payment/my-requests
router.get('/my-requests', protect, async (req, res) => {
  try {
    const requests = await PaymentRequest.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(20);
    res.json(requests);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load requests' });
  }
});

module.exports = router;
