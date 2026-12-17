// ================================
// USER MODEL - MongoDB Schema
// ================================
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  // Basic Info
  name: { type: String, required: true, trim: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, lowercase: true },
  bio: { type: String, default: '', maxlength: 200 },

  // Auth
  googleId: { type: String },
  password: { type: String }, // hashed, for guest/manual accounts
  isGuest: { type: Boolean, default: false },

  // Profile Picture
  // equippedAvatar: null means use default Facebook-style DP
  equippedAvatar: { type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem', default: null },
  customAvatarUrl: { type: String, default: null }, // premium custom upload

  // Economy
  magicalStones: { type: Number, default: 0 },
  lastDailyReward: { type: Date, default: null },

  // ── Chat Word Limit ──────────────────────────────────
  // Normal users: 2500 words per session
  // Premium users: unlimited (chatWordLimit ignored)
  // 2 stones = +150 words boost
  chatWordLimit: { type: Number, default: 2500 },
  chatWordsUsed: { type: Number, default: 0 },
  chatSessionId: { type: String, default: null },
  // ────────────────────────────────────────────────────

  // Premium
  isPremium: { type: Boolean, default: false },
  premiumExpiresAt: { type: Date, default: null },

  // Purchased shop items
  purchasedItems: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem' }],

  // Status
  isBanned: { type: Boolean, default: false },
  banReason: { type: String, default: '' },
  banExpiresAt: { type: Date, default: null }, // temp-ban expiry (null = permanent)
  isOnline: { type: Boolean, default: false },

  // Stats
  totalChats: { type: Number, default: 0 },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
}, { timestamps: true });

// Check if premium is still valid
userSchema.methods.checkPremiumStatus = function () {
  if (this.isPremium && this.premiumExpiresAt) {
    if (new Date() > this.premiumExpiresAt) {
      this.isPremium = false;
      this.premiumExpiresAt = null;
      this.save();
      return false;
    }
    return true;
  }
  return false;
};

// Get profile picture URL
userSchema.methods.getProfilePicture = function () {
  if (this.customAvatarUrl) return this.customAvatarUrl;
  if (this.equippedAvatar) return null; // populated separately
  return null; // will use default on frontend
};

module.exports = mongoose.model('User', userSchema);
