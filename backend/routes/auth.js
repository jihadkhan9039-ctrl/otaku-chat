// ================================
// AUTH ROUTES - Deep Link for Median App
// ================================
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

const client = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

const generateToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

// ─── Google OAuth (Frontend popup — website এর জন্য) ─────
router.post('/google', async (req, res) => {
  try {
    const { credential, userInfo } = req.body;
    const { sub: googleId, email, name, picture } = userInfo;

    if (!email) return res.status(400).json({ message: 'Google authentication failed' });

    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        name, email, googleId,
        customAvatarUrl: picture || '',
        magicalStones: 10,
      });
    } else {
      if (!user.googleId) user.googleId = googleId;
      if (!user.customAvatarUrl && picture) user.customAvatarUrl = picture;
      await user.save();
    }

    if (user.isBanned) {
      return res.status(403).json({ message: 'Account banned: ' + user.banReason });
    }

    const token = generateToken(user._id);
    res.json({
      token,
      user: {
        id: user._id, name: user.name, email: user.email,
        magicalStones: user.magicalStones, isPremium: user.isPremium,
        premiumExpiresAt: user.premiumExpiresAt, bio: user.bio,
        equippedAvatar: user.equippedAvatar,
        customAvatarUrl: user.customAvatarUrl, role: user.role,
      }
    });
  } catch (err) {
    console.error('Google auth error:', err);
    res.status(400).json({ message: 'Google authentication failed' });
  }
});

// ─── Google Redirect (App এর জন্য — browser এ open হবে) ──
// GET /api/auth/google-redirect
router.get('/google-redirect', (req, res) => {
  const source = req.query.source || 'web';
  const authUrl = client.generateAuthUrl({
    access_type: 'offline',
    scope: ['profile', 'email'],
    prompt: 'select_account',
    state: source, // 'app' or 'web' — callback এ ফিরে আসবে
  });
  res.redirect(authUrl);
});

// ─── Google OAuth Callback ────────────────────────────────
// GET /api/auth/google-callback
router.get('/google-callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    const source = state || 'web'; // 'app' or 'web'

    if (!code) {
      return res.redirect(`${process.env.FRONTEND_URL}/login?error=no_code`);
    }

    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    const { sub: googleId, email, name, picture } = payload;

    if (!email) {
      return res.redirect(`${process.env.FRONTEND_URL}/login?error=no_email`);
    }

    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        name, email, googleId,
        customAvatarUrl: picture || '',
        magicalStones: 10,
      });
    } else {
      if (!user.googleId) user.googleId = googleId;
      if (!user.customAvatarUrl && picture) user.customAvatarUrl = picture;
      await user.save();
    }

    if (user.isBanned) {
      return res.redirect(`${process.env.FRONTEND_URL}/login?error=banned`);
    }

    const token = generateToken(user._id);
    const userData = encodeURIComponent(JSON.stringify({
      id: user._id, name: user.name, email: user.email,
      magicalStones: user.magicalStones, isPremium: user.isPremium,
      premiumExpiresAt: user.premiumExpiresAt, bio: user.bio,
      equippedAvatar: user.equippedAvatar,
      customAvatarUrl: user.customAvatarUrl, role: user.role,
    }));

    if (source === 'app') {
      // ── Median App → deep link দিয়ে app এ ফিরবে ──
      res.redirect(`https://otaku-chat.vercel.app/login?token=${token}&user=${userData}`);
    } else {
      // ── Website → normal redirect ──
      res.redirect(`${process.env.FRONTEND_URL}/login?token=${token}&user=${userData}`);
    }

  } catch (err) {
    console.error('Google callback error:', err);
    res.redirect(`${process.env.FRONTEND_URL}/login?error=auth_failed`);
  }
});

// ─── Guest Login ──────────────────────────────────────────
router.post('/guest', async (req, res) => {
  try {
    const guestName = `Guest_${Math.floor(Math.random() * 99999)}`;
    const guestEmail = `guest_${Date.now()}@otakuchat.temp`;

    const user = await User.create({
      name: guestName, email: guestEmail,
      isGuest: true, magicalStones: 0,
    });

    const token = generateToken(user._id);
    res.json({
      token,
      user: { id: user._id, name: user.name, isGuest: true, magicalStones: 0 }
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create guest session' });
  }
});

// ─── Get Current User ─────────────────────────────────────
router.get('/me', protect, async (req, res) => {
  const user = await User.findById(req.user._id)
    .populate('equippedAvatar', 'imageUrl name')
    .populate('purchasedItems', 'imageUrl name category');

  res.json({
    id: user._id, name: user.name, email: user.email,
    bio: user.bio, magicalStones: user.magicalStones,
    isPremium: user.isPremium, premiumExpiresAt: user.premiumExpiresAt,
    equippedAvatar: user.equippedAvatar,
    customAvatarUrl: user.customAvatarUrl,
    purchasedItems: user.purchasedItems,
    isGuest: user.isGuest, role: user.role,
    totalChats: user.totalChats,
    lastDailyReward: user.lastDailyReward,
    createdAt: user.createdAt,
  });
});

// ─── Daily Reward ─────────────────────────────────────────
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

    const Transaction = require('../models/Transaction');
    await Transaction.create({
      user: user._id, type: 'daily_reward', amount: reward,
      description: `Daily login reward: +${reward} Magical Stones`
    });

    res.json({
      message: `+${reward} Magical Stones claimed!`,
      stones: user.magicalStones, reward
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to claim reward' });
  }
});

// ─── Update Profile ───────────────────────────────────────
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

// ─── Stats ───────────────────────────────────────────────
router.get('/stats', async (req, res) => {
  try {
    const { io } = require('../server');
    const sockets = await io.fetchSockets();
    const onlineUsers = sockets.length;
    const totalUsers = await User.countDocuments();
    const totalChats = await User.aggregate([
      { $group: { _id: null, total: { $sum: '$totalChats' } } }
    ]);
    res.json({
      totalUsers,
      onlineUsers,
      totalChats: totalChats[0]?.total || 0,
    });
  } catch {
    res.json({ totalUsers: 0, onlineUsers: 0, totalChats: 0 });
  }
});

module.exports = router;
