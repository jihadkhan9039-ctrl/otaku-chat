// ================================
// AUTH ROUTES
// ================================
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// Generate JWT token
const generateToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

// ─── Google OAuth Login ───────────────────────────────────
// POST /api/auth/google
router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body;
    
    // Verify Google token
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID
    });
    const payload = ticket.getPayload();
    const { sub: googleId, email, name, picture } = payload;

    // Find or create user
    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        name,
        email,
        googleId,
        magicalStones: 10, // Welcome bonus
      });
    } else if (!user.googleId) {
      user.googleId = googleId;
      await user.save();
    }

    if (user.isBanned) {
      return res.status(403).json({ message: 'Account banned: ' + user.banReason });
    }

    const token = generateToken(user._id);
    
    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        magicalStones: user.magicalStones,
        isPremium: user.isPremium,
        premiumExpiresAt: user.premiumExpiresAt,
        bio: user.bio,
        equippedAvatar: user.equippedAvatar,
        customAvatarUrl: user.customAvatarUrl,
        role: user.role,
      }
    });
  } catch (err) {
    console.error('Google auth error:', err);
    res.status(400).json({ message: 'Google authentication failed' });
  }
});

// ─── Guest Login ──────────────────────────────────────────
// POST /api/auth/guest
router.post('/guest', async (req, res) => {
  try {
    const guestName = `Guest_${Math.floor(Math.random() * 99999)}`;
    const guestEmail = `guest_${Date.now()}@otakuchat.temp`;
    
    const user = await User.create({
      name: guestName,
      email: guestEmail,
      isGuest: true,
      magicalStones: 0,
    });

    const token = generateToken(user._id);
    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        isGuest: true,
        magicalStones: 0,
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create guest session' });
  }
});

// ─── Get Current User ─────────────────────────────────────
// GET /api/auth/me
router.get('/me', protect, async (req, res) => {
  const user = await User.findById(req.user._id)
    .populate('equippedAvatar', 'imageUrl name')
    .populate('purchasedItems', 'imageUrl name category');
  
  res.json({
    id: user._id,
    name: user.name,
    email: user.email,
    bio: user.bio,
    magicalStones: user.magicalStones,
    isPremium: user.isPremium,
    premiumExpiresAt: user.premiumExpiresAt,
    equippedAvatar: user.equippedAvatar,
    customAvatarUrl: user.customAvatarUrl,
    purchasedItems: user.purchasedItems,
    isGuest: user.isGuest,
    role: user.role,
    totalChats: user.totalChats,
    lastDailyReward: user.lastDailyReward,
    createdAt: user.createdAt,
  });
});

// ─── Daily Reward ─────────────────────────────────────────
// POST /api/auth/daily-reward
router.post('/daily-reward', protect, async (req, res) => {
  try {
    const user = req.user;
    const now = new Date();
    const lastReward = user.lastDailyReward;
    
    if (lastReward) {
      const hoursSince = (now - lastReward) / (1000 * 60 * 60);
      if (hoursSince < 24) {
        const hoursLeft = Math.ceil(24 - hoursSince);
        return res.status(400).json({ 
          message: `Come back in ${hoursLeft} hours for your daily reward!`,
          hoursLeft
        });
      }
    }

    const reward = parseInt(process.env.DAILY_STONE_REWARD) || 3;
    user.magicalStones += reward;
    user.lastDailyReward = now;
    await user.save();

    // Log transaction
    const Transaction = require('../models/Transaction');
    await Transaction.create({
      user: user._id,
      type: 'daily_reward',
      amount: reward,
      description: `Daily login reward: +${reward} Magical Stones`
    });

    res.json({ 
      message: `+${reward} Magical Stones claimed!`,
      stones: user.magicalStones,
      reward
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to claim reward' });
  }
});

// ─── Update Profile ───────────────────────────────────────
// PUT /api/auth/profile
router.put('/profile', protect, async (req, res) => {
  try {
    const { name, bio } = req.body;
    const user = req.user;
    
    if (name) user.name = name.slice(0, 50);
    if (bio !== undefined) user.bio = bio.slice(0, 200);
    
    await user.save();
    res.json({ message: 'Profile updated', name: user.name, bio: user.bio });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update profile' });
  }
});

module.exports = router;
