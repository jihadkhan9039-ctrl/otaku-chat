const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, lowercase: true },
  bio: { type: String, default: '', maxlength: 200 },
  googleId: { type: String },
  password: { type: String },
  isGuest: { type: Boolean, default: false },
  equippedAvatar: { type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem', default: null },
  customAvatarUrl: { type: String, default: null },
  magicalStones: { type: Number, default: 0 },
  lastDailyReward: { type: Date, default: null },
  isPremium: { type: Boolean, default: false },
  premiumExpiresAt: { type: Date, default: null },
  purchasedItems: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem' }],
  isBanned: { type: Boolean, default: false },
  banReason: { type: String, default: '' },
  banExpiresAt: { type: Date, default: null }, 
  isOnline: { type: Boolean, default: false },
  totalChats: { type: Number, default: 0 },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
}, { timestamps: true });

// Premium check
userSchema.methods.checkPremiumStatus = function() {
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

// Ban check (Auto-unban if time expired)
userSchema.methods.checkBanStatus = function() {
  if (this.isBanned && this.banExpiresAt) {
    if (new Date() > this.banExpiresAt) {
      this.isBanned = false;
      this.banReason = '';
      this.banExpiresAt = null;
      this.save();
      return false;
    }
    return true;
  }
  return this.isBanned;
};

userSchema.methods.getProfilePicture = function() {
  if (this.customAvatarUrl) return this.customAvatarUrl;
  if (this.equippedAvatar && this.equippedAvatar.imageUrl) return this.equippedAvatar.imageUrl;
  return null;
};

module.exports = mongoose.model('User', userSchema);
