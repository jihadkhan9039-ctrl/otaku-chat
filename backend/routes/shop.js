// ================================
// SHOP ROUTES
// ================================
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const ShopItem = require('../models/ShopItem');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const { protect } = require('../middleware/auth');

// ─── Get all active shop items ────────────────────────────
// GET /api/shop
router.get('/', async (req, res) => {
  try {
    const { category } = req.query;
    const query = { isActive: true };
    if (category && category !== 'all') query.category = category;

    const items = await ShopItem.find(query).sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load shop' });
  }
});

// ─── Purchase item ────────────────────────────────────────
// POST /api/shop/buy/:itemId
router.post('/buy/:itemId', protect, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.itemId)) {
      return res.status(404).json({ message: 'Item not found or unavailable' });
    }

    const item = await ShopItem.findById(req.params.itemId);
    if (!item || !item.isActive) {
      return res.status(404).json({ message: 'Item not found or unavailable' });
    }

    const user = req.user;

    // Check premium restriction
    if (item.isPremiumOnly && !user.isPremium) {
      return res.status(403).json({ message: 'This item requires Premium membership' });
    }

    // Check if already purchased
    if (user.purchasedItems.some(id => id.toString() === item._id.toString())) {
      return res.status(400).json({ message: 'You already own this item' });
    }

    // Check balance
    if (user.magicalStones < item.price) {
      return res.status(400).json({
        message: `Not enough Magical Stones! Need ${item.price}, you have ${user.magicalStones}`,
      });
    }

    // Atomic purchase: guards against double-buy / double-spend races.
    const updated = await User.findOneAndUpdate(
      {
        _id: user._id,
        purchasedItems: { $ne: item._id },
        magicalStones: { $gte: item.price },
      },
      {
        $inc: { magicalStones: -item.price },
        $push: { purchasedItems: item._id },
      },
      { new: true }
    );

    if (!updated) {
      const fresh = await User.findById(user._id).select('magicalStones purchasedItems');
      if (fresh?.purchasedItems?.some(id => id.toString() === item._id.toString())) {
        return res.status(400).json({ message: 'You already own this item' });
      }
      return res.status(400).json({
        message: `Not enough Magical Stones! Need ${item.price}`,
      });
    }

    // Update item stats
    await ShopItem.findByIdAndUpdate(item._id, { $inc: { totalPurchases: 1 } });

    // Log transaction
    await Transaction.create({
      user: user._id,
      type: 'shop_purchase',
      amount: -item.price,
      description: `Purchased avatar: ${item.name}`,
      relatedItem: item._id,
    });

    res.json({
      message: `Successfully purchased "${item.name}"!`,
      stones: updated.magicalStones,
      item,
    });
  } catch (err) {
    res.status(500).json({ message: 'Purchase failed' });
  }
});

// ─── Equip avatar ─────────────────────────────────────────
// POST /api/shop/equip/:itemId
router.post('/equip/:itemId', protect, async (req, res) => {
  try {
    const user = req.user;
    const itemId = req.params.itemId;

    if (!mongoose.isValidObjectId(itemId)) {
      return res.status(400).json({ message: 'Invalid item' });
    }

    // Check ownership
    if (!user.purchasedItems.some(id => id.toString() === itemId)) {
      return res.status(403).json({ message: 'You do not own this item' });
    }

    const item = await ShopItem.findById(itemId).select('_id');
    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }

    user.equippedAvatar = item._id;
    user.customAvatarUrl = null; // Clear custom avatar when equipping shop item
    await user.save();

    res.json({ message: 'Avatar equipped!', equippedAvatar: item._id.toString() });
  } catch (err) {
    res.status(500).json({ message: 'Failed to equip avatar' });
  }
});

// ─── Remove equipped avatar (use default) ─────────────────
// POST /api/shop/unequip
router.post('/unequip', protect, async (req, res) => {
  try {
    req.user.equippedAvatar = null;
    req.user.customAvatarUrl = null;
    await req.user.save();
    res.json({ message: 'Now using default avatar' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to unequip avatar' });
  }
});

// ─── Buy premium with stones ──────────────────────────────
// POST /api/shop/buy-premium-stones
router.post('/buy-premium-stones', protect, async (req, res) => {
  try {
    const STONE_COST = 250;
    const DAYS = 30;

    // Atomic deduction guards against spending the same stones twice.
    const user = await User.findOneAndUpdate(
      { _id: req.user._id, magicalStones: { $gte: STONE_COST } },
      { $inc: { magicalStones: -STONE_COST } },
      { new: true }
    );

    if (!user) {
      const fresh = await User.findById(req.user._id).select('magicalStones');
      if (!fresh) return res.status(404).json({ message: 'User not found' });
      return res.status(400).json({
        message: `Need ${STONE_COST} Magical Stones for 30 days premium (you have ${fresh.magicalStones})`,
      });
    }

    const now = new Date();
    if (user.isPremium && user.premiumExpiresAt && user.premiumExpiresAt > now) {
      user.premiumExpiresAt = new Date(user.premiumExpiresAt.getTime() + DAYS * 86400000);
    } else {
      user.isPremium = true;
      user.premiumExpiresAt = new Date(now.getTime() + DAYS * 86400000);
    }
    await user.save();

    await Transaction.create({
      user: user._id,
      type: 'premium_purchase',
      amount: -STONE_COST,
      description: `Purchased 30-day Premium with ${STONE_COST} Magical Stones`,
    });

    res.json({
      message: '30-day Premium activated!',
      stones: user.magicalStones,
      premiumExpiresAt: user.premiumExpiresAt,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to purchase premium' });
  }
});

// ─── Boost word limit with stones ─────────────────────────
// POST /api/shop/boost-word-limit
// Cost: 2 Magical Stones → +150 words added to the user's session limit
router.post('/boost-word-limit', protect, async (req, res) => {
  try {
    const STONE_COST = 2;
    const WORD_BOOST = 150;

    // Premium users don't need boost
    if (req.user.isPremium) {
      return res.status(400).json({ message: 'Premium users already have unlimited words!' });
    }

    // Atomic deduction + boost
    const user = await User.findOneAndUpdate(
      { _id: req.user._id, isPremium: { $ne: true }, magicalStones: { $gte: STONE_COST } },
      { $inc: { magicalStones: -STONE_COST, chatWordLimit: WORD_BOOST } },
      { new: true }
    );

    if (!user) {
      const fresh = await User.findById(req.user._id).select('isPremium magicalStones');
      if (!fresh) return res.status(404).json({ message: 'User not found' });
      if (fresh.isPremium) {
        return res.status(400).json({ message: 'Premium users already have unlimited words!' });
      }
      return res.status(400).json({
        message: `Need ${STONE_COST} 🪨 Magical Stones to get +${WORD_BOOST} words. You have ${fresh.magicalStones} stones.`,
      });
    }

    await Transaction.create({
      user: user._id,
      type: 'word_boost',
      amount: -STONE_COST,
      description: `+${WORD_BOOST} word limit boost (2 stones)`,
    });

    const used = user.chatWordsUsed || 0;
    const remaining = Math.max(0, user.chatWordLimit - used);

    // Keep connected chat sockets in sync with the new limit.
    try {
      const { io } = require('../server');
      if (io) {
        io.sockets.sockets.forEach((sock) => {
          if (sock.user && sock.user.id === user._id.toString()) {
            sock.user.chatWordLimit = user.chatWordLimit;
            sock.user.chatWordsUsed = used;
            sock.emit('word_limit_update', {
              used,
              limit: user.chatWordLimit,
              remaining,
              isPremium: false,
              shared: false,
            });
          }
        });
      }
    } catch {
      // Socket sync is best-effort; the DB value is still correct.
    }

    res.json({
      message: `+${WORD_BOOST} words added! 🎉`,
      stones: user.magicalStones,
      newLimit: user.chatWordLimit,
      wordsUsed: used,
      remaining,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to boost word limit' });
  }
});

module.exports = router;
