// ================================
// ADMIN ROUTES - FULL CONTROL CENTER
// ================================
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const User = require('../models/User');
const ShopItem = require('../models/ShopItem');
const Transaction = require('../models/Transaction');
const PaymentRequest = require('../models/PaymentRequest');
const Report = require('../models/Report');
const PremiumPlan = require('../models/PremiumPlan');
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
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files allowed'), false);
    }
    cb(null, true);
  }
});

// ─── Admin Login ──────────────────────────────────────────
// POST /api/admin/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (
      username === process.env.ADMIN_USERNAME &&
      password === process.env.ADMIN_PASSWORD
    ) {
      const token = jwt.sign(
        { username, role: 'admin' },
        process.env.ADMIN_JWT_SECRET,
        { expiresIn: '24h' }
      );
      return res.json({ token, message: 'Admin login successful' });
    }
    res.status(401).json({ message: 'Invalid admin credentials' });
  } catch (err) {
    res.status(500).json({ message: 'Login failed' });
  }
});

// ─── Dashboard Stats ──────────────────────────────────────
// GET /api/admin/stats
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

    const recentTransactions = await Transaction.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('user', 'name email');

    res.json({
      totalUsers, premiumUsers, bannedUsers, pendingPayments, totalReports, totalItems,
      recentTransactions
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load stats' });
  }
});

// ────────────────────────────────────────────────────────────────────────────
// USER MANAGEMENT
// ────────────────────────────────────────────────────────────────────────────

// GET /api/admin/users - List all users
router.get('/users', adminProtect, async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '' } = req.query;
    const query = search
      ? { $or: [{ name: new RegExp(search, 'i') }, { email: new RegExp(search, 'i') }] }
      : {};
    
    const users = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await User.countDocuments(query);
    res.json({ users, total, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load users' });
  }
});

// GET /api/admin/users/:id
router.get('/users/:id', adminProtect, async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password')
      .populate('equippedAvatar', 'imageUrl name')
      .populate('purchasedItems', 'imageUrl name price');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load user' });
  }
});

// PUT /api/admin/users/:id - Edit user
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
      if (isPremium && premiumDays) {
        const expiry = new Date();
        expiry.setDate(expiry.getDate() + parseInt(premiumDays));
        user.premiumExpiresAt = expiry;
      }
      if (!isPremium) user.premiumExpiresAt = null;
    }
    if (isBanned !== undefined) {
      user.isBanned = isBanned;
      user.banReason = isBanned ? (banReason || 'Banned by admin') : '';
    }

    await user.save();
    res.json({ message: 'User updated', user });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update user' });
  }
});

// POST /api/admin/users/:id/stones - Add/remove stones
router.post('/users/:id/stones', adminProtect, async (req, res) => {
  try {
    const { amount, reason } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.magicalStones = Math.max(0, user.magicalStones + parseInt(amount));
    await user.save();

    await Transaction.create({
      user: user._id,
      type: amount > 0 ? 'admin_grant' : 'admin_deduct',
      amount: parseInt(amount),
      description: reason || `Admin ${amount > 0 ? 'granted' : 'deducted'} ${Math.abs(amount)} stones`
    });

    res.json({ message: `Stones updated: ${user.magicalStones}`, stones: user.magicalStones });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update stones' });
  }
});

// POST /api/admin/users/:id/premium - Grant premium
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

// ────────────────────────────────────────────────────────────────────────────
// SHOP MANAGEMENT
// ────────────────────────────────────────────────────────────────────────────

// GET /api/admin/shop - All items (including inactive)
router.get('/shop', adminProtect, async (req, res) => {
  try {
    const items = await ShopItem.find().sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load shop items' });
  }
});

// POST /api/admin/shop - Create item with image upload
router.post('/shop', adminProtect, upload.single('image'), async (req, res) => {
  try {
    const { name, description, price, category, isPremiumOnly } = req.body;
    
    let imageUrl;
    if (req.file) {
      imageUrl = `/uploads/avatars/${req.file.filename}`;
    } else if (req.body.imageUrl) {
      imageUrl = req.body.imageUrl; // Allow URL-based images
    } else {
      return res.status(400).json({ message: 'Image is required' });
    }

    const item = await ShopItem.create({
      name,
      description: description || '',
      imageUrl,
      price: parseInt(price),
      category: category || 'general',
      isPremiumOnly: isPremiumOnly === 'true' || isPremiumOnly === true,
    });

    res.json({ message: 'Shop item created', item });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create item: ' + err.message });
  }
});

// PUT /api/admin/shop/:id - Update item
router.put('/shop/:id', adminProtect, async (req, res) => {
  try {
    const { name, description, price, category, isPremiumOnly, isActive } = req.body;
    const item = await ShopItem.findByIdAndUpdate(
      req.params.id,
      { name, description, price: parseInt(price), category, isPremiumOnly, isActive },
      { new: true }
    );
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json({ message: 'Item updated', item });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update item' });
  }
});

// DELETE /api/admin/shop/:id - Delete item
router.delete('/shop/:id', adminProtect, async (req, res) => {
  try {
    await ShopItem.findByIdAndDelete(req.params.id);
    res.json({ message: 'Item deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete item' });
  }
});

// ────────────────────────────────────────────────────────────────────────────
// PAYMENT MANAGEMENT
// ────────────────────────────────────────────────────────────────────────────

// GET /api/admin/payments - All payment requests
router.get('/payments', adminProtect, async (req, res) => {
  try {
    const { status = 'pending' } = req.query;
    const query = status !== 'all' ? { status } : {};
    const payments = await PaymentRequest.find(query)
      .populate('user', 'name email magicalStones isPremium')
      .sort({ createdAt: -1 });
    res.json(payments);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load payments' });
  }
});

// POST /api/admin/payments/:id/approve - Approve payment
router.post('/payments/:id/approve', adminProtect, async (req, res) => {
  try {
    const { adminNote } = req.body;
    const payment = await PaymentRequest.findById(req.params.id).populate('user');
    if (!payment) return res.status(404).json({ message: 'Payment not found' });
    if (payment.status !== 'pending') return res.status(400).json({ message: 'Already processed' });

    const user = payment.user;

    // Grant stones if applicable
    if (payment.grantStones > 0) {
      user.magicalStones += payment.grantStones;
      await Transaction.create({
        user: user._id, type: 'payment_approval',
        amount: payment.grantStones,
        description: `Payment approved: +${payment.grantStones} Magical Stones`,
        paymentRequest: payment._id
      });
    }

    // Grant premium if applicable
    if (payment.grantPremiumDays > 0) {
      const now = new Date();
      if (user.isPremium && user.premiumExpiresAt > now) {
        user.premiumExpiresAt = new Date(user.premiumExpiresAt.getTime() + payment.grantPremiumDays * 86400000);
      } else {
        user.isPremium = true;
        user.premiumExpiresAt = new Date(now.getTime() + payment.grantPremiumDays * 86400000);
      }
    }

    await user.save();
    payment.status = 'approved';
    payment.adminNote = adminNote || 'Approved';
    payment.processedAt = new Date();
    await payment.save();

    res.json({ message: 'Payment approved and user credited' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to approve payment' });
  }
});

// POST /api/admin/payments/:id/reject
router.post('/payments/:id/reject', adminProtect, async (req, res) => {
  try {
    const { adminNote } = req.body;
    const payment = await PaymentRequest.findById(req.params.id);
    if (!payment) return res.status(404).json({ message: 'Payment not found' });
    payment.status = 'rejected';
    payment.adminNote = adminNote || 'Rejected';
    payment.processedAt = new Date();
    await payment.save();
    res.json({ message: 'Payment rejected' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to reject payment' });
  }
});

// ────────────────────────────────────────────────────────────────────────────
// REPORTS
// ────────────────────────────────────────────────────────────────────────────

// GET /api/admin/reports
router.get('/reports', adminProtect, async (req, res) => {
  try {
    const { status = 'pending' } = req.query;
    const query = status !== 'all' ? { status } : {};
    const reports = await Report.find(query)
      .populate('reporter', 'name email')
      .populate('reported', 'name email isBanned')
      .sort({ createdAt: -1 });
    res.json(reports);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load reports' });
  }
});

// PUT /api/admin/reports/:id
router.put('/reports/:id', adminProtect, async (req, res) => {
  try {
    const { status, adminNote } = req.body;
    const report = await Report.findByIdAndUpdate(
      req.params.id,
      { status, adminNote },
      { new: true }
    );
    res.json({ message: 'Report updated', report });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update report' });
  }
});

// ────────────────────────────────────────────────────────────────────────────
// PREMIUM PLANS
// ────────────────────────────────────────────────────────────────────────────

router.get('/plans', adminProtect, async (req, res) => {
  const plans = await PremiumPlan.find();
  res.json(plans);
});

router.post('/plans', adminProtect, async (req, res) => {
  try {
    const plan = await PremiumPlan.create(req.body);
    res.json({ message: 'Plan created', plan });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create plan' });
  }
});

router.put('/plans/:id', adminProtect, async (req, res) => {
  try {
    const plan = await PremiumPlan.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json({ message: 'Plan updated', plan });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update plan' });
  }
});

router.delete('/plans/:id', adminProtect, async (req, res) => {
  try {
    await PremiumPlan.findByIdAndDelete(req.params.id);
    res.json({ message: 'Plan deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete plan' });
  }
});

// GET /api/admin/transactions
router.get('/transactions', adminProtect, async (req, res) => {
  try {
    const transactions = await Transaction.find()
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load transactions' });
  }
});
// ─── Blocked Words ────────────────────────────────────────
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
    await Setting.findOneAndUpdate(
      { key: 'blocked_words' },
      { key: 'blocked_words', value: words },
      { upsert: true, new: true }
    );
    res.json({ message: 'Blocked words updated', words });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update blocked words' });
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

module.exports = router;
