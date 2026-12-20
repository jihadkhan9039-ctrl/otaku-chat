// ================================
// AUTH ROUTES - Deep Link for Median App
// ================================
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const { protect } = require('../middleware/auth');

const client = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

const generateToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

const publicUser = (user) => ({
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
  isGuest: user.isGuest,
  isGoogleAccount: !!user.googleId,
});

const clearExpiredBan = async (user) => {
  if (user.isBanned && user.banExpiresAt && new Date() > user.banExpiresAt) {
    user.isBanned = false;
    user.banReason = '';
    user.banExpiresAt = null;
    await user.save();
  }
  return user;
};

const clearExpiredPremium = async (user) => {
  if (user.isPremium && user.premiumExpiresAt && new Date() > user.premiumExpiresAt) {
    user.isPremium = false;
    user.premiumExpiresAt = null;
    await user.save();
  }
  return user;
};

// Verify the Google credential on the server instead of trusting client supplied userInfo.
const verifyGoogleCredential = async (credential) => {
  if (!credential || typeof credential !== 'string') {
    throw new Error('Missing Google credential');
  }
  if (!process.env.GOOGLE_CLIENT_ID) {
    throw new Error('Google login is not configured');
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;

  // ID token (JWT always starts with eyJ)
  if (/^eyJ[\w-]*\.[\w-]+\.[\w-]+$/.test(credential)) {
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    const payload = ticket.getPayload();
    if (!payload) throw new Error('Invalid Google token');
    return {
      googleId: payload.sub,
      email: payload.email,
      name: payload.name,
      picture: payload.picture,
    };
  }

  // OAuth access token (implicit flow from useGoogleLogin)
  const { data: tokenInfo } = await axios.get('https://oauth2.googleapis.com/tokeninfo', {
    params: { access_token: credential },
    timeout: 10000,
  });
  const audiences = tokenInfo
    ? [tokenInfo.aud, tokenInfo.azp, tokenInfo.issued_to].flat().filter(Boolean)
    : [];
  if (!tokenInfo || !audiences.includes(clientId)) {
    throw new Error('Google token was not issued for this app');
  }
  if (tokenInfo.exp && Number(tokenInfo.exp) * 1000 < Date.now()) {
    throw new Error('Google token expired');
  }

  const { data } = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${credential}` },
    timeout: 10000,
  });
  if (!data || !data.sub) throw new Error('Invalid Google profile');
  return {
    googleId: data.sub,
    email: data.email,
    name: data.name,
    picture: data.picture,
  };
};

const findOrCreateGoogleUser = async ({ googleId, email, name, picture }) => {
  if (!googleId || !email) throw new Error('Google account has no email');

  const normalizedEmail = String(email).trim().toLowerCase();
  const safeName = (typeof name === 'string' && name.trim().slice(0, 50))
    || normalizedEmail.split('@')[0];
  const pictureUrl = (typeof picture === 'string' && /^https?:\/\//i.test(picture))
    ? picture.slice(0, 500)
    : '';

  let user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    try {
      user = await User.create({
        name: safeName,
        email: normalizedEmail,
        googleId,
        customAvatarUrl: pictureUrl,
        magicalStones: 10,
      });
    } catch (err) {
      if (err.code !== 11000) throw err;
      user = await User.findOne({ email: normalizedEmail });
      if (!user) throw err;
    }
  } else {
    let changed = false;
    if (!user.googleId) { user.googleId = googleId; changed = true; }
    if (!user.customAvatarUrl && pictureUrl) { user.customAvatarUrl = pictureUrl; changed = true; }
    if (changed) await user.save();
  }

  await clearExpiredBan(user);
  await clearExpiredPremium(user);
  return user;
};

// ─── Google OAuth (Frontend popup — website এর জন্য) ─────
router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body || {};
    const profile = await verifyGoogleCredential(credential);
    const user = await findOrCreateGoogleUser(profile);

    if (user.isBanned) {
      return res.status(403).json({ message: 'Account banned: ' + (user.banReason || 'Contact support') });
    }

    const token = generateToken(user._id);
    res.json({ token, user: publicUser(user) });
  } catch (err) {
    console.error('Google auth error:', err.response?.data?.error_description || err.message);
    res.status(400).json({ message: 'Google authentication failed' });
  }
});

// ─── Google Redirect (App এর জন্য — browser এ open হবে) ──
// GET /api/auth/google-redirect
router.get('/google-redirect', (req, res) => {
  const source = req.query.source === 'app' ? 'app' : 'web';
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
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
  try {
    const { code } = req.query;

    if (!code || typeof code !== 'string') {
      return res.redirect(`${frontendUrl}/login?error=no_code`);
    }

    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) {
      return res.redirect(`${frontendUrl}/login?error=auth_failed`);
    }

    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload) {
      return res.redirect(`${frontendUrl}/login?error=auth_failed`);
    }

    const user = await findOrCreateGoogleUser({
      googleId: payload.sub,
      email: payload.email,
      name: payload.name,
      picture: payload.picture,
    });

    if (user.isBanned) {
      return res.redirect(`${frontendUrl}/login?error=banned`);
    }

    const token = generateToken(user._id);
    const userData = encodeURIComponent(JSON.stringify(publicUser(user)));
    res.redirect(`${frontendUrl}/login?token=${token}&user=${userData}`);
  } catch (err) {
    console.error('Google callback error:', err.message);
    res.redirect(`${frontendUrl}/login?error=auth_failed`);
  }
});

// ─── Guest Login ──────────────────────────────────────────
router.post('/guest', async (req, res) => {
  try {
    const guestName = `Guest_${Math.floor(Math.random() * 99999)}`;
    const guestEmail = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@otakuchat.temp`;

    const user = await User.create({
      name: guestName,
      email: guestEmail,
      isGuest: true,
      magicalStones: 0,
    });

    const token = generateToken(user._id);
    res.json({
      token,
      user: { id: user._id, name: user.name, isGuest: true, magicalStones: 0 },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create guest session' });
  }
});

// ─── Get Current User ─────────────────────────────────────
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('-password')
      .populate('equippedAvatar', 'imageUrl name')
      .populate('purchasedItems', 'imageUrl name category');

    if (!user) return res.status(404).json({ message: 'User not found' });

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
      isGoogleAccount: !!user.googleId,
      role: user.role,
      chatWordLimit: user.chatWordLimit,
      chatWordsUsed: user.chatWordsUsed,
      totalChats: user.totalChats,
      lastDailyReward: user.lastDailyReward,
      createdAt: user.createdAt,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load profile' });
  }
});

// ─── Daily Reward ─────────────────────────────────────────
router.post('/daily-reward', protect, async (req, res) => {
  try {
    const now = new Date();
    const reward = Math.max(1, parseInt(process.env.DAILY_STONE_REWARD, 10) || 3);
    const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // Atomic claim: only succeeds if the last reward is older than 24 hours.
    const user = await User.findOneAndUpdate(
      {
        _id: req.user._id,
        $or: [{ lastDailyReward: null }, { lastDailyReward: { $lte: cutoff } }],
      },
      { $inc: { magicalStones: reward }, $set: { lastDailyReward: now } },
      { new: true }
    );

    if (!user) {
      const fresh = await User.findById(req.user._id).select('lastDailyReward');
      if (!fresh) return res.status(404).json({ message: 'User not found' });
      const hoursSince = fresh.lastDailyReward
        ? (now - fresh.lastDailyReward) / (1000 * 60 * 60)
        : 24;
      const hoursLeft = Math.max(1, Math.ceil(24 - hoursSince));
      return res.status(400).json({
        message: `Come back in ${hoursLeft} hours for your daily reward!`,
        hoursLeft,
      });
    }

    await Transaction.create({
      user: user._id,
      type: 'daily_reward',
      amount: reward,
      description: `Daily login reward: +${reward} Magical Stones`,
    });

    res.json({
      message: `+${reward} Magical Stones claimed!`,
      stones: user.magicalStones,
      reward,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to claim reward' });
  }
});

// ─── Update Profile ───────────────────────────────────────
router.put('/profile', protect, async (req, res) => {
  try {
    const { name, bio } = req.body || {};
    const user = req.user;

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ message: 'Name is required' });
      }
      user.name = name.trim().slice(0, 50);
    }
    if (bio !== undefined) {
      if (typeof bio !== 'string') {
        return res.status(400).json({ message: 'Invalid bio' });
      }
      user.bio = bio.slice(0, 200);
    }

    await user.save();
    res.json({ message: 'Profile updated', name: user.name, bio: user.bio });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update profile' });
  }
});

// ─── Upload Custom Avatar (Premium) ───────────────────────
const AVATAR_MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const avatarUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const uploadPath = path.join(__dirname, '../uploads/avatars');
      if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath, { recursive: true });
      cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
      const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
      cb(null, 'avatar-' + unique + (AVATAR_MIME_EXT[file.mimetype] || '.jpg'));
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!AVATAR_MIME_EXT[file.mimetype]) {
      return cb(new Error('Only JPG, PNG, WEBP or GIF images are allowed'), false);
    }
    cb(null, true);
  },
});

const requirePremium = (req, res, next) => {
  if (!req.user.isPremium) {
    return res.status(403).json({ message: 'Custom avatar upload requires Premium membership!' });
  }
  next();
};

router.post('/avatar', protect, requirePremium, avatarUpload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Image file is required' });

    const user = req.user;
    const oldUrl = user.customAvatarUrl;
    user.customAvatarUrl = `/uploads/avatars/${req.file.filename}`;
    user.equippedAvatar = null;
    await user.save();

    if (oldUrl && oldUrl.startsWith('/uploads/avatars/')) {
      const oldPath = path.join(__dirname, '..', 'uploads', 'avatars', path.basename(oldUrl));
      fs.unlink(oldPath, () => {});
    }

    res.json({ message: 'Avatar uploaded!', customAvatarUrl: user.customAvatarUrl });
  } catch (err) {
    res.status(500).json({ message: 'Failed to upload avatar' });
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
