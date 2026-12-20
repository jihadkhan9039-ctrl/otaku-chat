// ================================
// AUTH MIDDLEWARE
// ================================
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Protect user routes
const protect = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'No token provided' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');

    if (!user) return res.status(401).json({ message: 'User not found' });

    // Check temporary ban expiry
    if (user.isBanned && user.banExpiresAt && new Date() > user.banExpiresAt) {
      user.isBanned = false;
      user.banReason = '';
      user.banExpiresAt = null;
      await user.save();
    }

    if (user.isBanned) return res.status(403).json({ message: 'Account banned: ' + user.banReason });

    // Auto-check premium expiry
    if (user.isPremium && user.premiumExpiresAt && new Date() > user.premiumExpiresAt) {
      user.isPremium = false;
      user.premiumExpiresAt = null;
      await user.save();
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

// Protect admin routes
const adminProtect = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'No admin token' });

    const decoded = jwt.verify(token, process.env.ADMIN_JWT_SECRET);
    if (decoded.role !== 'admin') return res.status(403).json({ message: 'Not authorized' });

    req.admin = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid admin token' });
  }
};

// Optional auth (for guest mode)
const optionalAuth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (user) {
        if (user.isBanned && user.banExpiresAt && new Date() > user.banExpiresAt) {
          user.isBanned = false;
          user.banReason = '';
          user.banExpiresAt = null;
          await user.save();
        }
        if (!user.isBanned) {
          if (user.isPremium && user.premiumExpiresAt && new Date() > user.premiumExpiresAt) {
            user.isPremium = false;
            user.premiumExpiresAt = null;
            await user.save();
          }
          req.user = user;
        }
      }
    }
  } catch {
    // Ignore invalid token for optional auth
  }
  next();
};

module.exports = { protect, adminProtect, optionalAuth };
