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

// ─── Google Redirect (App এর জন্য) ───────────────────────
router.get('/google-redirect', (req, res) => {
  const source = req.query.source || 'web';
  const authUrl = client.generateAuthUrl({
    access_type: 'offline',
    scope: ['profile', 'email'],
    prompt: 'select_account',
    state: source,
  });
  res.redirect(authUrl);
});

// ─── Google OAuth Callback ────────────────────────────────
router.get('/google-callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    const source = state || 'web';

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
      // ── Median App → HTML page দেখাবে ──
      res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Login Successful</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: #0a0a0f;
      color: #fff;
      font-family: sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      text-align: center;
      padding: 20px;
    }
    .card {
      background: rgba(124,58,237,0.1);
      border: 1px solid rgba(124,58,237,0.3);
      border-radius: 20px;
      padding: 40px 30px;
      max-width: 360px;
      width: 100%;
    }
    .emoji { font-size: 60px; margin-bottom: 16px; }
    h2 { color: #a78bfa; margin-bottom: 8px; font-size: 22px; }
    p { color: #888; font-size: 14px; margin-bottom: 24px; }
    .btn {
      display: block;
      width: 100%;
      padding: 14px;
      background: linear-gradient(135deg, #7c3aed, #a78bfa);
      color: #fff;
      border: none;
      border-radius: 12px;
      font-size: 16px;
      font-weight: 700;
      cursor: pointer;
      text-decoration: none;
      margin-bottom: 12px;
    }
    .btn-secondary {
      background: rgba(255,255,255,0.05);
      border: 1px solid rgba(255,255,255,0.15);
    }
  </style>
  <script>
    var TOKEN = '${token}';
    var USER_DATA = '${userData}';
    var APP_URL = 'https://otaku-chat.vercel.app/login?token=' + TOKEN + '&user=' + USER_DATA;

    window.onload = function() {
      // Median JS Bridge দিয়ে সরাসরি app এর page navigate করো
      try {
        if (window.median && window.median.window && window.median.window.location) {
          window.median.window.location.replace(APP_URL);
          return;
        }
      } catch(e) {}

      // GoNative bridge
      try {
        if (window.gonative && window.gonative.window && window.gonative.window.location) {
          window.gonative.window.location.replace(APP_URL);
          return;
        }
      } catch(e) {}

      // Median postMessage bridge
      try {
        window.parent.postMessage({ action: 'navigate', url: APP_URL }, '*');
      } catch(e) {}

      // 1 second পর automatically navigate
      setTimeout(function() {
        window.location.replace(APP_URL);
      }, 1000);
    };

    function openApp() {
      // Median JS bridge দিয়ে navigate
      try {
        if (window.median) {
          window.median.window.location.replace(APP_URL);
          return;
        }
        if (window.gonative) {
          window.gonative.window.location.replace(APP_URL);
          return;
        }
      } catch(e) {}
      window.location.replace(APP_URL);
    }
  </script>
</head>
<body>
  <div class="card">
    <div class="emoji">✅</div>
    <h2>Login Successful!</h2>
    <p>Welcome back! Tap below to continue.</p>
    <button class="btn" onclick="openApp()">
      🚀 Open Otaku Chat App
    </button>
    <a class="btn btn-secondary" href="${APP_URL}">
      🌐 Open in Browser
    </a>
  </div>
</body>
</html>`);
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
