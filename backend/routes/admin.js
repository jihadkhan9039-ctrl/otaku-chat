// ================================
// ADMIN ROUTES - FULL CONTROL CENTER
// ================================
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');

const User = require('../models/User');
const ShopItem = require('../models/ShopItem');
const Transaction = require('../models/Transaction');
const PaymentRequest = require('../models/PaymentRequest');
const Report = require('../models/Report');
const PremiumPlan = require('../models/PremiumPlan');
const Quiz = require('../models/Quiz');
const QuizZone = require('../models/QuizZone');
const { adminProtect } = require('../middleware/auth');
const { finalizeZone, maybeStartZone, maybeEndZone, parseDateTime } = require('../utils/quizZone');

const OPTION_KEYS = ['A', 'B', 'C', 'D'];
const SHOP_CATEGORIES = ['anime', 'cool', 'vip', 'rare', 'premium', 'general'];
const REPORT_STATUSES = ['pending', 'reviewed', 'action_taken', 'dismissed'];
const ZONE_STATUSES = ['inactive', 'scheduled', 'active', 'ended'];

const isValidId = (id) => mongoose.isValidObjectId(id);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
const toFiniteNumber = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cleanOptions = (options) => {
  if (!options || typeof options !== 'object' || Array.isArray(options)) return null;
  const cleaned = {};
  for (const k of OPTION_KEYS) {
    const val = options[k];
    if (!isNonEmptyString(val)) return null;
    cleaned[k] = val.trim().slice(0, 300);
  }
  return cleaned;
};

// ── Bangladesh time (UTC+6) ──────────────────────────────
const bdTodayStr = () => {
  const now = new Date();
  const bd = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  return bd.toISOString().split('T')[0];
};

// ─── File Upload Setup ────────────────────────────────────
const IMAGE_MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(__dirname, '../uploads/avatars');
    if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath, { recursive: true });
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'avatar-' + unique + (IMAGE_MIME_EXT[file.mimetype] || '.jpg'));
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!IMAGE_MIME_EXT[file.mimetype]) {
      return cb(new Error('Only JPG, PNG, WEBP or GIF images are allowed'), false);
    }
    cb(null, true);
  },
});

const removeUploadedFile = (file) => {
  if (!file?.path) return;
  fs.unlink(file.path, () => {});
};

// ─── Admin Login ──────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD || !process.env.ADMIN_JWT_SECRET) {
      return res.status(500).json({ message: 'Admin login is not configured on the server' });
    }
    if (
      typeof username === 'string' &&
      typeof password === 'string' &&
      username === process.env.ADMIN_USERNAME &&
      password === process.env.ADMIN_PASSWORD
    ) {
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
      User.countDocuments(), User.countDocuments({ isPremium: true }),
      User.countDocuments({ isBanned: true }), PaymentRequest.countDocuments({ status: 'pending' }),
      Report.countDocuments({ status: 'pending' }), ShopItem.countDocuments({ isActive: true }),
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
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
    const lim = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';

    const query = search
      ? {
          $or: [
            { name: new RegExp(escapeRegex(search), 'i') },
            { email: new RegExp(escapeRegex(search), 'i') },
          ],
        }
      : {};

    const users = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .limit(lim)
      .skip((pageNum - 1) * lim);
    const total = await User.countDocuments(query);
    res.json({ users, total, pages: Math.ceil(total / lim) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load users' });
  }
});

router.get('/users/:id', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'User not found' });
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

router.put('/users/:id', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'User not found' });
    const { name, bio, magicalStones, isPremium, premiumDays, isBanned, banReason } = req.body || {};
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (name !== undefined) {
      if (!isNonEmptyString(name)) return res.status(400).json({ message: 'Name is required' });
      user.name = name.trim().slice(0, 50);
    }
    if (bio !== undefined) {
      if (typeof bio !== 'string') return res.status(400).json({ message: 'Invalid bio' });
      user.bio = bio.slice(0, 200);
    }
    if (magicalStones !== undefined) {
      const stones = toFiniteNumber(magicalStones);
      if (stones === null || stones < 0) {
        return res.status(400).json({ message: 'Invalid stones amount' });
      }
      user.magicalStones = Math.floor(stones);
    }
    if (isPremium !== undefined) {
      user.isPremium = !!isPremium;
      if (user.isPremium) {
        const days = premiumDays === undefined || premiumDays === null || premiumDays === ''
          ? 30
          : toFiniteNumber(premiumDays);
        if (days === null || days <= 0) {
          return res.status(400).json({ message: 'Invalid premium days' });
        }
        const base = user.premiumExpiresAt && user.premiumExpiresAt > new Date()
          ? user.premiumExpiresAt
          : new Date();
        user.premiumExpiresAt = new Date(base.getTime() + Math.min(3650, Math.floor(days)) * 86400000);
      } else {
        user.premiumExpiresAt = null;
      }
    }
    if (isBanned !== undefined) {
      user.isBanned = !!isBanned;
      user.banReason = user.isBanned
        ? (typeof banReason === 'string' && banReason.trim() ? banReason.trim().slice(0, 200) : 'Banned by admin')
        : '';
      user.banExpiresAt = null;
    }

    await user.save();
    const safeUser = user.toObject();
    delete safeUser.password;
    res.json({ message: 'User updated', user: safeUser });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update user' });
  }
});

router.post('/users/:id/stones', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'User not found' });
    const { amount, reason } = req.body || {};
    const delta = toFiniteNumber(amount);
    if (delta === null || Math.trunc(delta) === 0) {
      return res.status(400).json({ message: 'Invalid stones amount' });
    }
    const intAmount = Math.trunc(delta);

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const before = user.magicalStones || 0;
    user.magicalStones = Math.max(0, before + intAmount);
    const applied = user.magicalStones - before;

    if (applied === 0) {
      return res.status(400).json({ message: 'No change in stones (cannot deduct below 0)' });
    }

    await user.save();
    const note = typeof reason === 'string' && reason.trim()
      ? reason.trim().slice(0, 200)
      : `Admin ${applied > 0 ? 'granted' : 'deducted'} ${Math.abs(applied)} stones`;
    await Transaction.create({
      user: user._id,
      type: applied > 0 ? 'admin_grant' : 'admin_deduct',
      amount: applied,
      description: note,
    });
    res.json({ message: `Stones updated: ${user.magicalStones}`, stones: user.magicalStones });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update stones' });
  }
});

router.post('/users/:id/premium', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'User not found' });
    const { days } = req.body || {};
    const numDays = toFiniteNumber(days);
    if (numDays === null || numDays <= 0) {
      return res.status(400).json({ message: 'Invalid number of days' });
    }
    const safeDays = Math.min(3650, Math.floor(numDays));

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const now = new Date();
    if (user.isPremium && user.premiumExpiresAt && user.premiumExpiresAt > now) {
      user.premiumExpiresAt = new Date(user.premiumExpiresAt.getTime() + safeDays * 86400000);
    } else {
      user.isPremium = true;
      user.premiumExpiresAt = new Date(now.getTime() + safeDays * 86400000);
    }
    await user.save();
    res.json({ message: `${safeDays} days premium granted`, premiumExpiresAt: user.premiumExpiresAt });
  } catch (err) {
    res.status(500).json({ message: 'Failed to grant premium' });
  }
});

router.post('/users/:id/temp-ban', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'User not found' });
    const { hours, reason } = req.body || {};
    const numHours = hours === undefined ? 1 : toFiniteNumber(hours);
    if (numHours === null || numHours <= 0) {
      return res.status(400).json({ message: 'Invalid ban duration' });
    }
    const safeHours = Math.min(24 * 365, numHours);

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    const banExpiry = new Date(Date.now() + safeHours * 60 * 60 * 1000);
    user.isBanned = true;
    user.banReason = typeof reason === 'string' && reason.trim()
      ? reason.trim().slice(0, 200)
      : `Temporary ban for ${safeHours} hours`;
    user.banExpiresAt = banExpiry;
    await user.save();
    res.json({ message: `User banned for ${safeHours} hours`, banExpiresAt: banExpiry });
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
    const { name, description, price, category, isPremiumOnly } = req.body || {};

    if (!isNonEmptyString(name)) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'Item name is required' });
    }
    const priceNum = toFiniteNumber(price);
    if (priceNum === null || priceNum < 0) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'Valid price is required' });
    }
    if (category !== undefined && category !== '' && !SHOP_CATEGORIES.includes(category)) {
      removeUploadedFile(req.file);
      return res.status(400).json({ message: 'Invalid category' });
    }

    let imageUrl = '';
    if (req.file) {
      imageUrl = `/uploads/avatars/${req.file.filename}`;
    } else if (isNonEmptyString(req.body?.imageUrl)) {
      imageUrl = req.body.imageUrl.trim().slice(0, 1000);
    } else {
      return res.status(400).json({ message: 'Image is required' });
    }

    const premiumOnly =
      isPremiumOnly === true || isPremiumOnly === 'true' || isPremiumOnly === '1' || isPremiumOnly === 1;

    const item = await ShopItem.create({
      name: name.trim().slice(0, 100),
      description: typeof description === 'string' ? description.slice(0, 500) : '',
      imageUrl,
      price: Math.floor(priceNum),
      category: category || 'general',
      isPremiumOnly: premiumOnly,
    });
    res.json({ message: 'Shop item created', item });
  } catch (err) {
    removeUploadedFile(req.file);
    res.status(500).json({ message: 'Failed to create item: ' + err.message });
  }
});

router.put('/shop/:id', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'Item not found' });
    const item = await ShopItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });

    const { name, description, price, category, isPremiumOnly, isActive, imageUrl } = req.body || {};

    if (name !== undefined) {
      if (!isNonEmptyString(name)) return res.status(400).json({ message: 'Item name is required' });
      item.name = name.trim().slice(0, 100);
    }
    if (description !== undefined) {
      if (typeof description !== 'string') return res.status(400).json({ message: 'Invalid description' });
      item.description = description.slice(0, 500);
    }
    if (price !== undefined) {
      const priceNum = toFiniteNumber(price);
      if (priceNum === null || priceNum < 0) return res.status(400).json({ message: 'Valid price is required' });
      item.price = Math.floor(priceNum);
    }
    if (category !== undefined) {
      if (!SHOP_CATEGORIES.includes(category)) return res.status(400).json({ message: 'Invalid category' });
      item.category = category;
    }
    if (isPremiumOnly !== undefined) {
      item.isPremiumOnly =
        isPremiumOnly === true || isPremiumOnly === 'true' || isPremiumOnly === '1' || isPremiumOnly === 1;
    }
    if (isActive !== undefined) {
      item.isActive = !(isActive === false || isActive === 'false' || isActive === 0 || isActive === '0');
    }
    if (imageUrl !== undefined) {
      if (!isNonEmptyString(imageUrl)) return res.status(400).json({ message: 'Invalid image URL' });
      item.imageUrl = imageUrl.trim().slice(0, 1000);
    }

    await item.save();
    res.json({ message: 'Item updated', item });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update item' });
  }
});

router.delete('/shop/:id', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'Item not found' });
    const item = await ShopItem.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });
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
    const status = typeof req.query.status === 'string' ? req.query.status : 'pending';
    const query = status !== 'all' ? { status } : {};
    const payments = await PaymentRequest.find(query)
      .populate('user', 'name email magicalStones isPremium')
      .sort({ createdAt: -1 });
    res.json(payments);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load payments' });
  }
});

router.post('/payments/:id/approve', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'Payment not found' });
    const { adminNote } = req.body || {};

    const existing = await PaymentRequest.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Payment not found' });
    if (existing.status !== 'pending') return res.status(400).json({ message: 'Already processed' });

    // Atomically claim the pending request so two admins can't double-credit it.
    const payment = await PaymentRequest.findOneAndUpdate(
      { _id: existing._id, status: 'pending' },
      {
        $set: {
          status: 'approved',
          adminNote: (typeof adminNote === 'string' && adminNote.trim() ? adminNote.trim().slice(0, 300) : 'Approved'),
          processedAt: new Date(),
        },
      },
      { new: true }
    );
    if (!payment) return res.status(400).json({ message: 'Already processed' });

    try {
      const user = await User.findById(payment.user);
      if (!user) throw new Error('User not found');

      const grantStones = Number(payment.grantStones) || 0;
      const grantPremiumDays = Number(payment.grantPremiumDays) || 0;

      if (grantStones > 0) {
        user.magicalStones = (user.magicalStones || 0) + grantStones;
        await Transaction.create({
          user: user._id,
          type: 'payment_approval',
          amount: grantStones,
          description: `Payment approved: +${grantStones} Magical Stones`,
          paymentRequest: payment._id,
        });
      }
      if (grantPremiumDays > 0) {
        const now = new Date();
        if (user.isPremium && user.premiumExpiresAt && user.premiumExpiresAt > now) {
          user.premiumExpiresAt = new Date(user.premiumExpiresAt.getTime() + grantPremiumDays * 86400000);
        } else {
          user.isPremium = true;
          user.premiumExpiresAt = new Date(now.getTime() + grantPremiumDays * 86400000);
        }
      }
      await user.save();
    } catch (creditErr) {
      // Roll back the approval if crediting failed so admin can retry.
      await PaymentRequest.updateOne(
        { _id: payment._id },
        { $set: { status: 'pending', processedAt: null, adminNote: '' } }
      ).catch(() => {});
      console.error('Payment approve credit failed:', creditErr.message);
      return res.status(500).json({ message: 'Failed to credit user; payment left pending' });
    }

    res.json({ message: 'Payment approved and user credited' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to approve payment' });
  }
});

router.post('/payments/:id/reject', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'Payment not found' });
    const { adminNote } = req.body || {};

    const existing = await PaymentRequest.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Payment not found' });
    if (existing.status !== 'pending') return res.status(400).json({ message: 'Already processed' });

    const payment = await PaymentRequest.findOneAndUpdate(
      { _id: existing._id, status: 'pending' },
      {
        $set: {
          status: 'rejected',
          adminNote: (typeof adminNote === 'string' && adminNote.trim() ? adminNote.trim().slice(0, 300) : 'Rejected'),
          processedAt: new Date(),
        },
      },
      { new: true }
    );
    if (!payment) return res.status(400).json({ message: 'Already processed' });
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
    const status = typeof req.query.status === 'string' ? req.query.status : 'pending';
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

router.put('/reports/:id', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'Report not found' });
    const { status, adminNote } = req.body || {};
    if (!REPORT_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid report status' });
    }
    if (adminNote !== undefined && typeof adminNote !== 'string') {
      return res.status(400).json({ message: 'Invalid admin note' });
    }
    const report = await Report.findByIdAndUpdate(
      req.params.id,
      {
        status,
        adminNote: typeof adminNote === 'string' ? adminNote.slice(0, 500) : '',
      },
      { new: true, runValidators: true }
    );
    if (!report) return res.status(404).json({ message: 'Report not found' });
    res.json({ message: 'Report updated', report });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update report' });
  }
});

// ────────────────────────────────────────────────────────────
// PREMIUM PLANS
// ────────────────────────────────────────────────────────────
router.get('/plans', adminProtect, async (req, res) => {
  try {
    const plans = await PremiumPlan.find();
    res.json(plans);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load plans' });
  }
});

router.post('/plans', adminProtect, async (req, res) => {
  try {
    const { name, days, priceTaka, priceStones, isActive, description } = req.body || {};
    if (!isNonEmptyString(name)) return res.status(400).json({ message: 'Plan name is required' });
    const d = toFiniteNumber(days);
    const p = toFiniteNumber(priceTaka);
    if (d === null || d <= 0) return res.status(400).json({ message: 'Invalid days' });
    if (p === null || p < 0) return res.status(400).json({ message: 'Invalid price' });
    const ps = priceStones === undefined ? 0 : toFiniteNumber(priceStones);
    if (ps === null || ps < 0) return res.status(400).json({ message: 'Invalid stone price' });

    const plan = await PremiumPlan.create({
      name: name.trim().slice(0, 100),
      days: Math.floor(d),
      priceTaka: p,
      priceStones: Math.floor(ps),
      isActive: isActive !== false,
      description: typeof description === 'string' ? description.slice(0, 300) : '',
    });
    res.json({ message: 'Plan created', plan });
  } catch (err) {
    res.status(500).json({ message: 'Failed' });
  }
});

router.put('/plans/:id', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'Plan not found' });
    const plan = await PremiumPlan.findById(req.params.id);
    if (!plan) return res.status(404).json({ message: 'Plan not found' });

    const { name, days, priceTaka, priceStones, isActive, description } = req.body || {};
    if (name !== undefined) {
      if (!isNonEmptyString(name)) return res.status(400).json({ message: 'Plan name is required' });
      plan.name = name.trim().slice(0, 100);
    }
    if (days !== undefined) {
      const d = toFiniteNumber(days);
      if (d === null || d <= 0) return res.status(400).json({ message: 'Invalid days' });
      plan.days = Math.floor(d);
    }
    if (priceTaka !== undefined) {
      const p = toFiniteNumber(priceTaka);
      if (p === null || p < 0) return res.status(400).json({ message: 'Invalid price' });
      plan.priceTaka = p;
    }
    if (priceStones !== undefined) {
      const ps = toFiniteNumber(priceStones);
      if (ps === null || ps < 0) return res.status(400).json({ message: 'Invalid stone price' });
      plan.priceStones = Math.floor(ps);
    }
    if (isActive !== undefined) plan.isActive = !!isActive;
    if (description !== undefined) {
      if (typeof description !== 'string') return res.status(400).json({ message: 'Invalid description' });
      plan.description = description.slice(0, 300);
    }

    await plan.save();
    res.json({ message: 'Plan updated', plan });
  } catch (err) {
    res.status(500).json({ message: 'Failed' });
  }
});

router.delete('/plans/:id', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'Plan not found' });
    const plan = await PremiumPlan.findByIdAndDelete(req.params.id);
    if (!plan) return res.status(404).json({ message: 'Plan not found' });
    res.json({ message: 'Plan deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed' });
  }
});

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
    res.json({ words: Array.isArray(setting?.value) ? setting.value : [] });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load blocked words' });
  }
});

router.post('/blocked-words', adminProtect, async (req, res) => {
  try {
    const Setting = require('../models/Setting');
    const { words } = req.body || {};
    if (!Array.isArray(words)) {
      return res.status(400).json({ message: 'Words must be an array' });
    }
    const cleaned = [];
    for (const w of words) {
      if (typeof w !== 'string') continue;
      const word = w.trim().toLowerCase().slice(0, 50);
      if (word && !cleaned.includes(word)) cleaned.push(word);
      if (cleaned.length >= 500) break;
    }
    await Setting.findOneAndUpdate(
      { key: 'blocked_words' },
      { key: 'blocked_words', value: cleaned },
      { upsert: true, new: true }
    );
    res.json({ message: 'Blocked words updated', words: cleaned });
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
    const requested = typeof req.query.date === 'string' ? req.query.date : '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : bdTodayStr();
    const quizzes = await Quiz.find({ type: 'daily', quizDate: date }).sort({ order: 1 });
    res.json(quizzes);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load quizzes' });
  }
});

// POST /api/admin/quiz/daily
router.post('/quiz/daily', adminProtect, async (req, res) => {
  try {
    const { question, options, correctAnswer, stoneReward, quizDate } = req.body || {};
    if (!isNonEmptyString(question)) {
      return res.status(400).json({ message: 'Question is required' });
    }
    const cleanedOptions = cleanOptions(options);
    if (!cleanedOptions) {
      return res.status(400).json({ message: 'All four options (A-D) are required' });
    }
    if (!OPTION_KEYS.includes(correctAnswer)) {
      return res.status(400).json({ message: 'Invalid correct answer' });
    }

    let reward = 3;
    if (stoneReward !== undefined && stoneReward !== null && stoneReward !== '') {
      const r = toFiniteNumber(stoneReward);
      if (r === null || r < 0 || r > 100000) {
        return res.status(400).json({ message: 'Invalid stone reward' });
      }
      reward = Math.floor(r);
    }

    const date = typeof quizDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(quizDate)
      ? quizDate
      : bdTodayStr();

    const count = await Quiz.countDocuments({ type: 'daily', quizDate: date });
    const quiz = await Quiz.create({
      type: 'daily',
      question: question.trim().slice(0, 1000),
      options: cleanedOptions,
      correctAnswer,
      stoneReward: reward,
      quizDate: date,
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
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'Quiz not found' });
    const quiz = await Quiz.findOne({ _id: req.params.id, type: 'daily' });
    if (!quiz) return res.status(404).json({ message: 'Quiz not found' });

    const { question, options, correctAnswer, stoneReward, quizDate, isActive, order } = req.body || {};

    if (question !== undefined) {
      if (!isNonEmptyString(question)) return res.status(400).json({ message: 'Question is required' });
      quiz.question = question.trim().slice(0, 1000);
    }
    if (options !== undefined) {
      const cleanedOptions = cleanOptions(options);
      if (!cleanedOptions) return res.status(400).json({ message: 'All four options (A-D) are required' });
      quiz.options = cleanedOptions;
    }
    if (correctAnswer !== undefined) {
      if (!OPTION_KEYS.includes(correctAnswer)) return res.status(400).json({ message: 'Invalid correct answer' });
      quiz.correctAnswer = correctAnswer;
    }
    if (stoneReward !== undefined) {
      const r = toFiniteNumber(stoneReward);
      if (r === null || r < 0 || r > 100000) return res.status(400).json({ message: 'Invalid stone reward' });
      quiz.stoneReward = Math.floor(r);
    }
    if (quizDate !== undefined) {
      if (typeof quizDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(quizDate)) {
        return res.status(400).json({ message: 'Invalid quiz date' });
      }
      quiz.quizDate = quizDate;
    }
    if (isActive !== undefined) quiz.isActive = !!isActive;
    if (order !== undefined) {
      const o = toFiniteNumber(order);
      if (o === null) return res.status(400).json({ message: 'Invalid order' });
      quiz.order = Math.floor(o);
    }

    await quiz.save();
    res.json({ message: 'Quiz updated', quiz });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update quiz' });
  }
});

// DELETE /api/admin/quiz/daily/:id
router.delete('/quiz/daily/:id', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'Quiz not found' });
    const quiz = await Quiz.findOneAndDelete({ _id: req.params.id, type: 'daily' });
    if (!quiz) return res.status(404).json({ message: 'Quiz not found' });
    res.json({ message: 'Quiz deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete quiz' });
  }
});

// ── Quiz Zone ───────────────────────────────────────────

router.get('/quiz/zone', adminProtect, async (req, res) => {
  try {
    const zones = await QuizZone.find().sort({ createdAt: -1 }).limit(5);
    for (const zone of zones) {
      await maybeStartZone(zone);
      await maybeEndZone(zone);
    }
    res.json(zones);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load zones' });
  }
});

router.post('/quiz/zone', adminProtect, async (req, res) => {
  try {
    const { title, description, prize, prizePremiumDays, startTime, status, duration } = req.body || {};

    if (!isNonEmptyString(title)) {
      return res.status(400).json({ message: 'Title is required' });
    }
    const zoneStatus = status || 'inactive';
    if (!['inactive', 'scheduled', 'active'].includes(zoneStatus)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const dur = duration === undefined ? 30 : toFiniteNumber(duration);
    if (dur === null || dur <= 0) {
      return res.status(400).json({ message: 'Invalid duration' });
    }
    const minutes = Math.min(1440, Math.floor(dur));

    let parsedStart = null;
    if (startTime !== undefined && startTime !== null && startTime !== '') {
      parsedStart = parseDateTime(startTime);
      if (!parsedStart) return res.status(400).json({ message: 'Invalid start time' });
    }
    if (zoneStatus === 'scheduled') {
      if (!parsedStart || parsedStart.getTime() <= Date.now()) {
        return res.status(400).json({ message: 'Scheduled start time must be in the future' });
      }
    }

    const days = prizePremiumDays === undefined ? 30 : toFiniteNumber(prizePremiumDays);
    if (days === null || days < 0) {
      return res.status(400).json({ message: 'Invalid prize premium days' });
    }

    let finalStart = parsedStart;
    let finalEnd = null;
    if (zoneStatus === 'active') {
      finalStart = new Date();
      finalEnd = new Date(finalStart.getTime() + minutes * 60000);
    }

    const zone = await QuizZone.create({
      title: title.trim().slice(0, 100),
      description: typeof description === 'string' ? description.slice(0, 500) : '',
      prize: isNonEmptyString(prize) ? prize.trim().slice(0, 100) : 'Crunchyroll Premium',
      prizePremiumDays: Math.min(3650, Math.floor(days)),
      duration: minutes,
      startTime: finalStart,
      endTime: finalEnd,
      status: zoneStatus,
    });
    res.json({ message: 'Quiz Zone created!', zone });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create zone' });
  }
});

router.put('/quiz/zone/:id', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(404).json({ message: 'Zone not found' });
    const zone = await QuizZone.findById(req.params.id);
    if (!zone) return res.status(404).json({ message: 'Zone not found' });

    const { status, startTime, prize, prizePremiumDays, title, description, duration } = req.body || {};

    if (title !== undefined) {
      if (!isNonEmptyString(title)) return res.status(400).json({ message: 'Title is required' });
      zone.title = title.trim().slice(0, 100);
    }
    if (description !== undefined) {
      if (typeof description !== 'string') return res.status(400).json({ message: 'Invalid description' });
      zone.description = description.slice(0, 500);
    }
    if (prize !== undefined) {
      if (typeof prize !== 'string') return res.status(400).json({ message: 'Invalid prize' });
      zone.prize = prize.trim().slice(0, 100);
    }
    if (prizePremiumDays !== undefined) {
      const days = toFiniteNumber(prizePremiumDays);
      if (days === null || days < 0) return res.status(400).json({ message: 'Invalid prize premium days' });
      zone.prizePremiumDays = Math.min(3650, Math.floor(days));
    }
    if (duration !== undefined) {
      const dur = toFiniteNumber(duration);
      if (dur === null || dur <= 0) return res.status(400).json({ message: 'Invalid duration' });
      zone.duration = Math.min(1440, Math.floor(dur));
      if (zone.status === 'active' && zone.startTime) {
        zone.endTime = new Date(zone.startTime.getTime() + zone.duration * 60000);
      }
    }
    if (startTime !== undefined) {
      if (startTime === null || startTime === '') {
        zone.startTime = null;
      } else {
        const parsed = parseDateTime(startTime);
        if (!parsed) return res.status(400).json({ message: 'Invalid start time' });
        zone.startTime = parsed;
        if (zone.status === 'active') {
          zone.endTime = new Date(zone.startTime.getTime() + (zone.duration || 30) * 60000);
        }
      }
    }

    if (status !== undefined) {
      if (!ZONE_STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Invalid status' });
      }
      if (status === 'scheduled') {
        if (!zone.startTime || zone.startTime.getTime() <= Date.now()) {
          return res.status(400).json({ message: 'Scheduled start time must be in the future' });
        }
        zone.status = 'scheduled';
        zone.endTime = null;
      } else if (status === 'active') {
        if (zone.status !== 'active') {
          zone.startTime = new Date();
          zone.endTime = new Date(Date.now() + (zone.duration || 30) * 60000);
        }
        zone.status = 'active';
        zone.leaderboardExpiresAt = null;
      } else if (status === 'ended') {
        // finalizeZone builds final leaderboard and awards the prize once.
        await finalizeZone(zone);
        return res.json({ message: 'Zone updated', zone });
      } else {
        zone.status = 'inactive';
        zone.endTime = null;
      }
    }

    await zone.save();
    res.json({ message: 'Zone updated', zone });
  } catch (err) {
    res.status(500).json({ message: 'Failed to update zone' });
  }
});

router.post('/quiz/zone/:zoneId/questions', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.zoneId)) return res.status(404).json({ message: 'Zone not found' });
    const zone = await QuizZone.findById(req.params.zoneId).select('_id');
    if (!zone) return res.status(404).json({ message: 'Zone not found' });

    const { question, options, correctAnswer, order } = req.body || {};
    if (!isNonEmptyString(question)) {
      return res.status(400).json({ message: 'Question is required' });
    }
    const cleanedOptions = cleanOptions(options);
    if (!cleanedOptions) {
      return res.status(400).json({ message: 'All four options (A-D) are required' });
    }
    if (!OPTION_KEYS.includes(correctAnswer)) {
      return res.status(400).json({ message: 'Invalid correct answer' });
    }

    let orderNum = toFiniteNumber(order);
    if (orderNum === null) {
      orderNum = await Quiz.countDocuments({ type: 'zone', zoneEvent: zone._id });
    }

    const quiz = await Quiz.create({
      type: 'zone',
      zoneEvent: zone._id,
      question: question.trim().slice(0, 1000),
      options: cleanedOptions,
      correctAnswer,
      order: Math.floor(orderNum),
    });
    res.json({ message: 'Question added!', quiz });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add question' });
  }
});

router.get('/quiz/zone/:zoneId/questions', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.zoneId)) return res.status(404).json({ message: 'Zone not found' });
    const quizzes = await Quiz.find({ type: 'zone', zoneEvent: req.params.zoneId }).sort({ order: 1 });
    res.json(quizzes);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load questions' });
  }
});

router.delete('/quiz/zone/:zoneId/questions/:qId', adminProtect, async (req, res) => {
  try {
    if (!isValidId(req.params.zoneId) || !isValidId(req.params.qId)) {
      return res.status(404).json({ message: 'Question not found' });
    }
    const quiz = await Quiz.findOneAndDelete({
      _id: req.params.qId,
      type: 'zone',
      zoneEvent: req.params.zoneId,
    });
    if (!quiz) return res.status(404).json({ message: 'Question not found' });
    res.json({ message: 'Question deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete question' });
  }
});

module.exports = router;
