// ================================
// ADMIN ROUTES - FULL CONTROL CENTER
// ================================
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const User = require('../models/User');
const ShopItem = require('../models/ShopItem');
const Transaction = require('../models/Transaction');
const PaymentRequest = require('../models/PaymentRequest');
const Report = require('../models/Report');
const PremiumPlan = require('../models/PremiumPlan');
const Quiz = require('../models/Quiz');
const QuizZone = require('../models/QuizZone');
const QuizSubmission = require('../models/QuizSubmission');
const { adminProtect } = require('../middleware/auth');

// ─── File Upload Setup ────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(__dirname, '../uploads/avatars');
    if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath, { recursive: true });
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'avatar-' + unique + path.extname(file.originalname));
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Only image files allowed'), false);
    cb(null, true);
  }
});

// ─── Admin Login ──────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (username === process.env.ADMIN_USERNAME && password === process.env.ADMIN_PASSWORD) {
      const token = jwt.sign({ username, role: 'admin' }, process.env.ADMIN_JWT_SECRET, { expiresIn: '24h' });
      return res.json({ token, message: 'Admin login successful' });
    }
    res.status(401).json({ message: 'Invalid admin credentials' });
  } catch (err) {
    res.status(500).json({ message: 'Login failed' });
  }
});

// ─── Dashboard Stats ──────────────────────────────────────
router.get('/stats', adminProtect, async (req, res) => {
  try {
    const [totalUsers, premiumUsers, bannedUsers, pendingPayments, totalReports, totalItems] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isPremium: true }),
      User.countDocuments({ isBanned: true }),
      PaymentRequest.countDocuments({ status: 'pending' }),
      Report.countDocuments({ status: 'pending' }),
      ShopItem.countDocuments({ isActive: true }),
    ]);
    const recentTransactions = await Transaction.find().sort({ createdAt: -1 }).limit(10).populate('user', 'name email');
    res.json({ totalUsers, premiumUsers, bannedUsers, pendingPayments, totalReports, totalItems, recentTransactions });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load stats' });
  }
});

// ────────────────────────────────────────────────────────────
// USER MANAGEMENT
// ────────────────────────────────────────────────────────────
router.get('/users', adminProtect, async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '' } = req.query;
    const query = search ? { $or: [{ name: new RegExp(search, 'i') }, { email: new RegExp(search, 'i') }] } : {};
    const users = await User.find(query).select('-password').sort({ createdAt: -1 }).limit(limit * 1).skip((page - 1) * limit);
    const total = await User.countDocuments(query);
    res.json({ users, total, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load users' });
  }
});

router.get('/users/:id', adminProtect, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password').populate('equippedAvatar', 'imageUrl name').populate('purchasedItems', 'imageUrl name price');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load user' });
  }
});

router.put('/users/:id', adminProtect, async (req, res) => {
  try {
    const { name, bio, magicalStones, isPremium, premiumDays, isBanned, banReason } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (name !== undefined) user.name = name;
    if (bio !== undefined) user.bio = bio;
    if (magicalStones !== undefined) user.magicalStones = magicalStones;
    if (isPremium !== undefined) {
      user.isPremium = isPremium;
      if (isPremium && premiumDays) { const expiry = new Date(); expiry.setDate(expiry.getDate() + parseInt(premiumDays)); user.premiumExpiresAt = expiry; }
      if (!isPremium) user.premiumExpiresAt = null;
    }
    if (isBanned !== undefined) { user.isBanned = isBanned; user.banReason = isBanned ? (banReason || 'Banned by admin') : ''; }
    await user.save();
    res.json({ message: 'User updated', user });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update user' });
  }
});

router.post('/users/:id/stones', adminProtect, async (req, res) => {
  try {
    const { amount, reason } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    user.magicalStones = Math.max(0, user.magicalStones + parseInt(amount));
    await user.save();
    await Transaction.create({ user: user._id, type: amount > 0 ? 'admin_grant' : 'admin_deduct', amount: parseInt(amount), description: reason || `Admin ${amount > 0 ? 'granted' : 'deducted'} ${Math.abs(amount)} stones` });
    res.json({ message: `Stones updated: ${user.magicalStones}`, stones: user.magicalStones });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update stones' });
  }
});

router.post('/users/:id/premium', adminProtect, async (req, res) => {
  try {
    const { days } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const now = new Date();
    if (user.isPremium && user.premiumExpiresAt > now) {
      user.premiumExpiresAt = new Date(user.premiumExpiresAt.getTime() + days * 24 * 60 * 60 * 1000);
    } else {
      user.isPremium = true;
      user.premiumExpiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    }
    await user.save();
    res.json({ message: `${days} days premium granted`, premiumExpiresAt: user.premiumExpiresAt });
  } catch (err) {
    res.status(500).json({ message: 'Failed to grant premium' });
  }
});

router.post('/users/:id/temp-ban', adminProtect, async (req, res) => {
  try {
    const { hours, reason } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const banExpiry = new Date();
    banExpiry.setHours(banExpiry.getHours() + parseInt(hours || 1));
    user.isBanned = true;
    user.banReason = reason || `Temporary ban for ${hours} hours`;
    user.banExpiresAt = banExpiry;
    await user.save();
    res.json({ message: `User banned for ${hours} hours`, banExpiresAt: banExpiry });
  } catch (err) {
    res.status(500).json({ message: 'Failed to temp ban user' });
  }
});

// ────────────────────────────────────────────────────────────
// SHOP MANAGEMENT
// ────────────────────────────────────────────────────────────
router.get('/shop', adminProtect, async (req, res) => {
  try {
    const items = await ShopItem.find().sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load shop items' });
  }
});

router.post('/shop', adminProtect, upload.single('image'), async (req, res) => {
  try {
    const { name, description, price, category, isPremiumOnly } = req.body;
    let imageUrl;
    if (req.file) { imageUrl = `/uploads/avatars/${req.file.filename}`; }
    else if (req.body.imageUrl) { imageUrl = req.body.imageUrl; }
    else { return res.status(400).json({ message: 'Image is required' }); }
    const item = await ShopItem.create({ name, description: description || '', imageUrl, price: parseInt(price), category: category || 'general', isPremiumOnly: isPremiumOnly === 'true' || isPremiumOnly === true });
    res.json({ message: 'Shop item created', item });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create item: ' + err.message });
  }
});

router.put('/shop/:id', adminProtect, async (req, res) => {
  try {
    const { name, description, price, category, isPremiumOnly, isActive } = req.body;
    const item = await ShopItem.findByIdAndUpdate(req.params.id, { name, description, price: parseInt(price), category, isPremiumOnly, isActive }, { new: true });
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json({ message: 'Item updated', item });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update item' });
  }
});

router.delete('/shop/:id', adminProtect, async (req, res) => {
  try {
    await ShopItem.findByIdAndDelete(req.params.id);
    res.json({ message: 'Item deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete item' });
  }
});

// ────────────────────────────────────────────────────────────
// PAYMENT MANAGEMENT
// ────────────────────────────────────────────────────────────
router.get('/payments', adminProtect, async (req, res) => {
  try {
    const { status = 'pending' } = req.query;
    const query = status !== 'all' ? { status } : {};
    const payments = await PaymentRequest.find(query).populate('user', 'name email magicalStones isPremium').sort({ createdAt: -1 });
    res.json(payments);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load payments' });
  }
});

router.post('/payments/:id/approve', adminProtect, async (req, res) => {
  try {
    const { adminNote } = req.body;
    const payment = await PaymentRequest.findById(req.params.id).populate('user');
    if (!payment) return res.status(404).json({ message: 'Payment not found' });
    if (payment.status !== 'pending') return res.status(400).json({ message: 'Already processed' });
    const user = payment.user;
    if (payment.grantStones > 0) {
      user.magicalStones += payment.grantStones;
      await Transaction.create({ user: user._id, type: 'payment_approval', amount: payment.grantStones, description: `Payment approved: +${payment.grantStones} Magical Stones`, paymentRequest: payment._id });
    }
    if (payment.grantPremiumDays > 0) {
      const now = new Date();
      if (user.isPremium && user.premiumExpiresAt > now) { user.premiumExpiresAt = new Date(user.premiumExpiresAt.getTime() + payment.grantPremiumDays * 86400000); }
      else { user.isPremium = true; user.premiumExpiresAt = new Date(now.getTime() + payment.grantPremiumDays * 86400000); }
    }
    await user.save();
    payment.status = 'approved'; payment.adminNote = adminNote || 'Approved'; payment.processedAt = new Date();
    await payment.save();
    res.json({ message: 'Payment approved and user credited' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to approve payment' });
  }
});

router.post('/payments/:id/reject', adminProtect, async (req, res) => {
  try {
    const { adminNote } = req.body;
    const payment = await PaymentRequest.findById(req.params.id);
    if (!payment) return res.status(404).json({ message: 'Payment not found' });
    payment.status = 'rejected'; payment.adminNote = adminNote || 'Rejected'; payment.processedAt = new Date();
    await payment.save();
    res.json({ message: 'Payment rejected' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to reject payment' });
  }
});

// ────────────────────────────────────────────────────────────
// REPORTS
// ────────────────────────────────────────────────────────────
router.get('/reports', adminProtect, async (req, res) => {
  try {
    const { status = 'pending' } = req.query;
    const query = status !== 'all' ? { status } : {};
    const reports = await Report.find(query).populate('reporter', 'name email').populate('reported', 'name email isBanned').sort({ createdAt: -1 });
    res.json(reports);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load reports' });
  }
});

router.put('/reports/:id', adminProtect, async (req, res) => {
  try {
    const { status, adminNote } = req.body;
    const report = await Report.findByIdAndUpdate(req.params.id, { status, adminNote }, { new: true });
    res.json({ message: 'Report updated', report });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update report' });
  }
});

// ────────────────────────────────────────────────────────────
// PREMIUM PLANS
// ────────────────────────────────────────────────────────────
router.get('/plans', adminProtect, async (req, res) => { const plans = await PremiumPlan.find(); res.json(plans); });
router.post('/plans', adminProtect, async (req, res) => { try { const plan = await PremiumPlan.create(req.body); res.json({ message: 'Plan created', plan }); } catch (err) { res.status(500).json({ message: 'Failed to create plan' }); } });
router.put('/plans/:id', adminProtect, async (req, res) => { try { const plan = await PremiumPlan.findByIdAndUpdate(req.params.id, req.body, { new: true }); res.json({ message: 'Plan updated', plan }); } catch (err) { res.status(500).json({ message: 'Failed to update plan' }); } });
router.delete('/plans/:id', adminProtect, async (req, res) => { try { await PremiumPlan.findByIdAndDelete(req.params.id); res.json({ message: 'Plan deleted' }); } catch (err) { res.status(500).json({ message: 'Failed to delete plan' }); } });

router.get('/transactions', adminProtect, async (req, res) => {
  try {
    const transactions = await Transaction.find().populate('user', 'name email').sort({ createdAt: -1 }).limit(100);
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load transactions' });
  }
});

// ────────────────────────────────────────────────────────────
// BLOCKED WORDS
// ────────────────────────────────────────────────────────────
router.get('/blocked-words', adminProtect, async (req, res) => {
  try {
    const Setting = require('../models/Setting');
    const setting = await Setting.findOne({ key: 'blocked_words' });
    res.json({ words: setting?.value || [] });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load blocked words' });
  }
});

router.post('/blocked-words', adminProtect, async (req, res) => {
  try {
    const Setting = require('../models/Setting');
    const { words } = req.body;
    await Setting.findOneAndUpdate({ key: 'blocked_words' }, { key: 'blocked_words', value: words }, { upsert: true, new: true });
    res.json({ message: 'Blocked words updated', words });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update blocked words' });
  }
});

// ────────────────────────────────────────────────────────────
// QUIZ MANAGEMENT
// ────────────────────────────────────────────────────────────

// ── Daily Quiz ──────────────────────────────────────────

// GET /api/admin/quiz/daily?date=YYYY-MM-DD
router.get('/quiz/daily', adminProtect, async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    const quizzes = await Quiz.find({ type: 'daily', quizDate: date }).sort({ order: 1 });
    res.json(quizzes);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load quizzes' });
  }
});

// POST /api/admin/quiz/daily - Create daily quiz
router.post('/quiz/daily', adminProtect, async (req, res) => {
  try {
    const { question, options, correctAnswer, stoneReward, quizDate } = req.body;
    if (!question || !options || !correctAnswer) return res.status(400).json({ message: 'Question, options, correctAnswer required' });

    const count = await Quiz.countDocuments({ type: 'daily', quizDate });
    const quiz = await Quiz.create({
      type: 'daily',
      question, options, correctAnswer,
      stoneReward: stoneReward || 3,
      quizDate: quizDate || new Date().toISOString().split('T')[0],
      order: count,
    });
    res.json({ message: 'Daily quiz created!', quiz });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create quiz' });
  }
});

// PUT /api/admin/quiz/daily/:id
router.put('/quiz/daily/:id', adminProtect, async (req, res) => {
  try {
    const quiz = await Quiz.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!quiz) return res.status(404).json({ message: 'Quiz not found' });
    res.json({ message: 'Quiz updated', quiz });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update quiz' });
  }
});

// DELETE /api/admin/quiz/daily/:id
router.delete('/quiz/daily/:id', adminProtect, async (req, res) => {
  try {
    await Quiz.findByIdAndDelete(req.params.id);
    res.json({ message: 'Quiz deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete quiz' });
  }
});

// ── Quiz Zone ───────────────────────────────────────────

// GET /api/admin/quiz/zone - Get latest zone event
router.get('/quiz/zone', adminProtect, async (req, res) => {
  try {
    const zones = await QuizZone.find().sort({ createdAt: -1 }).limit(5);
    res.json(zones);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load zones' });
  }
});

// POST /api/admin/quiz/zone - Create zone event
router.post('/quiz/zone', adminProtect, async (req, res) => {
  try {
    const { title, description, prize, prizePremiumDays, startTime, status } = req.body;
    const zone = await QuizZone.create({
      title, description, prize, prizePremiumDays,
      startTime: startTime ? new Date(startTime) : null,
      status: status || 'inactive',
    });
    res.json({ message: 'Quiz Zone created!', zone });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create zone' });
  }
});

// PUT /api/admin/quiz/zone/:id - Update zone status/settings
router.put('/quiz/zone/:id', adminProtect, async (req, res) => {
  try {
    const { status, startTime, prize, prizePremiumDays, title, description } = req.body;
    const zone = await QuizZone.findById(req.params.id);
    if (!zone) return res.status(404).json({ message: 'Zone not found' });

    if (title !== undefined) zone.title = title;
    if (description !== undefined) zone.description = description;
    if (prize !== undefined) zone.prize = prize;
    if (prizePremiumDays !== undefined) zone.prizePremiumDays = prizePremiumDays;
    if (startTime !== undefined) zone.startTime = startTime ? new Date(startTime) : null;

    if (status !== undefined) {
      zone.status = status;
      if (status === 'active') {
        zone.startTime = zone.startTime || new Date();
        zone.endTime = new Date((zone.startTime || new Date()).getTime() + zone.duration * 60 * 1000);
      }
      if (status === 'ended') {
        zone.leaderboardExpiresAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000); // 3 days
        // Winner কে prize দাও
        if (zone.leaderboard.length > 0) {
          const winner = zone.leaderboard[0];
          if (winner.user && zone.prizePremiumDays > 0) {
            const winnerUser = await User.findById(winner.user);
            if (winnerUser) {
              const now = new Date();
              if (winnerUser.isPremium && winnerUser.premiumExpiresAt > now) {
                winnerUser.premiumExpiresAt = new Date(winnerUser.premiumExpiresAt.getTime() + zone.prizePremiumDays * 86400000);
              } else {
                winnerUser.isPremium = true;
                winnerUser.premiumExpiresAt = new Date(now.getTime() + zone.prizePremiumDays * 86400000);
              }
              await winnerUser.save();
            }
          }
        }
      }
    }

    await zone.save();
    res.json({ message: 'Zone updated', zone });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update zone' });
  }
});

// POST /api/admin/quiz/zone/:zoneId/questions - Add question to zone
router.post('/quiz/zone/:zoneId/questions', adminProtect, async (req, res) => {
  try {
    const { question, options, correctAnswer } = req.body;
    const zone = await QuizZone.findById(req.params.zoneId);
    if (!zone) return res.status(404).json({ message: 'Zone not found' });

    const count = await Quiz.countDocuments({ type: 'zone', zoneEvent: zone._id });
    const quiz = await Quiz.create({
      type: 'zone',
      zoneEvent: zone._id,
      question, options, correctAnswer,
      order: count,
    });
    res.json({ message: 'Question added!', quiz });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add question' });
  }
});

// GET /api/admin/quiz/zone/:zoneId/questions
router.get('/quiz/zone/:zoneId/questions', adminProtect, async (req, res) => {
  try {
    const quizzes = await Quiz.find({ type: 'zone', zoneEvent: req.params.zoneId }).sort({ order: 1 });
    res.json(quizzes);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load questions' });
  }
});

// DELETE /api/admin/quiz/zone/:zoneId/questions/:qId
router.delete('/quiz/zone/:zoneId/questions/:qId', adminProtect, async (req, res) => {
  try {
    await Quiz.findByIdAndDelete(req.params.qId);
    res.json({ message: 'Question deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete question' });
  }
});

module.exports = router;
