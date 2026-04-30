// ================================
// SHOP ROUTES
// ================================
const express = require('express');
const router = express.Router();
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
    if (user.purchasedItems.includes(item._id)) {
      return res.status(400).json({ message: 'You already own this item' });
    }

    // Check balance
    if (user.magicalStones < item.price) {
      return res.status(400).json({
        message: `Not enough Magical Stones! Need ${item.price}, you have ${user.magicalStones}`
      });
    }

    // Deduct stones and add item
    user.magicalStones -= item.price;
    user.purchasedItems.push(item._id);
    await user.save();

    // Update item stats
    item.totalPurchases += 1;
    await item.save();

    // Log transaction
    await Transaction.create({
      user: user._id,
      type: 'shop_purchase',
      amount: -item.price,
      description: `Purchased avatar: ${item.name}`,
      relatedItem: item._id
    });

    res.json({
      message: `Successfully purchased "${item.name}"!`,
      stones: user.magicalStones,
      item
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

    // Check ownership
    if (!user.purchasedItems.map(id => id.toString()).includes(itemId)) {
      return res.status(403).json({ message: 'You do not own this item' });
    }

    user.equippedAvatar = itemId;
    user.customAvatarUrl = null; // Clear custom avatar when equipping shop item
    await user.save();

    res.json({ message: 'Avatar equipped!', equippedAvatar: itemId });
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
    const user = req.user;
    const STONE_COST = 250;
    const DAYS = 30;

    if (user.magicalStones < STONE_COST) {
      return res.status(400).json({
        message: `Need ${STONE_COST} Magical Stones for 30 days premium`
      });
    }

    user.magicalStones -= STONE_COST;
    const now = new Date();
    if (user.isPremium && user.premiumExpiresAt > now) {
      user.premiumExpiresAt = new Date(user.premiumExpiresAt.getTime() + DAYS * 24 * 60 * 60 * 1000);
    } else {
      user.isPremium = true;
      user.premiumExpiresAt = new Date(now.getTime() + DAYS * 24 * 60 * 60 * 1000);
    }
    await user.save();

    await Transaction.create({
      user: user._id,
      type: 'premium_purchase',
      amount: -STONE_COST,
      description: `Purchased 30-day Premium with ${STONE_COST} Magical Stones`
    });

    res.json({
      message: '30-day Premium activated!',
      stones: user.magicalStones,
      premiumExpiresAt: user.premiumExpiresAt
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to purchase premium' });
  }
});

// ─── Boost word limit with stones ─────────────────────────
// POST /api/shop/boost-word-limit
// Cost: 2 Magical Stones → +150 words added to current session limit
router.post('/boost-word-limit', protect, async (req, res) => {
  try {
    const user = req.user;
    const STONE_COST = 2;
    const WORD_BOOST = 150;

    // Premium users don't need boost
    if (user.isPremium) {
      return res.status(400).json({ message: 'Premium users already have unlimited words!' });
    }

    // Check stone balance
    if (user.magicalStones < STONE_COST) {
      return res.status(400).json({
        message: `Need ${STONE_COST} 🪨 Magical Stones to get +${WORD_BOOST} words. You have ${user.magicalStones} stones.`
      });
    }

    // Deduct stones and increase word limit
    user.magicalStones -= STONE_COST;
    user.chatWordLimit = (user.chatWordLimit || 2500) + WORD_BOOST;
    await user.save();

    // Log transaction
    await Transaction.create({
      user: user._id,
      type: 'word_boost',
      amount: -STONE_COST,
      description: `+${WORD_BOOST} word limit boost (2 stones)`
    });

    res.json({
      message: `+${WORD_BOOST} words added! 🎉`,
      stones: user.magicalStones,
      newLimit: user.chatWordLimit,
      wordsUsed: user.chatWordsUsed || 0,
      remaining: user.chatWordLimit - (user.chatWordsUsed || 0),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to boost word limit' });
  }
});

module.exports = router;
