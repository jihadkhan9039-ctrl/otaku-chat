// ================================
// PAYMENT ROUTES
// ================================
const express = require('express');
const router = express.Router();
const PaymentRequest = require('../models/PaymentRequest');
const PremiumPlan = require('../models/PremiumPlan');
const { protect } = require('../middleware/auth');

// Prices must match what the Market page shows to the user.
const GRANT_MAP = {
  premium_7days: { grantPremiumDays: 7, amountTaka: 20, grantStones: 0 },
  premium_30days: { grantPremiumDays: 30, amountTaka: 200, grantStones: 0 },
  stones_pack: { grantPremiumDays: 0, amountTaka: 65, grantStones: 100 },
};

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
    const { requestType, whatsappTxId, userNote } = req.body || {};

    if (typeof requestType !== 'string' || !Object.prototype.hasOwnProperty.call(GRANT_MAP, requestType)) {
      return res.status(400).json({ message: 'Invalid request type' });
    }
    const grant = GRANT_MAP[requestType];

    if (typeof whatsappTxId !== 'string' || !whatsappTxId.trim()) {
      return res.status(400).json({ message: 'Transaction ID is required' });
    }
    const txId = whatsappTxId.trim().slice(0, 100);
    const note = typeof userNote === 'string' ? userNote.trim().slice(0, 300) : '';

    // One pending request per type per user.
    const existingPending = await PaymentRequest.findOne({
      user: req.user._id,
      requestType,
      status: 'pending',
    });
    if (existingPending) {
      return res.status(409).json({
        message: 'You already have a pending request of this type. Please wait for admin approval.',
      });
    }

    // Same transaction ID cannot be reused on another active request.
    const duplicateTx = await PaymentRequest.findOne({
      whatsappTxId: txId,
      status: { $ne: 'rejected' },
    });
    if (duplicateTx) {
      return res.status(409).json({ message: 'This transaction ID has already been submitted.' });
    }

    const request = await PaymentRequest.create({
      user: req.user._id,
      requestType,
      amountTaka: grant.amountTaka,
      grantStones: grant.grantStones,
      grantPremiumDays: grant.grantPremiumDays,
      whatsappTxId: txId,
      userNote: note,
    });

    res.json({
      message: 'Payment request submitted! Admin will verify and credit your account.',
      requestId: request._id,
      whatsappNumber: process.env.WHATSAPP_NUMBER,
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
