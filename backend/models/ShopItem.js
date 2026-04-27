// ================================
// SHOP ITEM MODEL
// ================================
const mongoose = require('mongoose');

const shopItemSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  imageUrl: { type: String, required: true },
  
  // Pricing in Magical Stones
  price: { type: Number, required: true, min: 0 },
  
  // Category
  category: {
    type: String,
    enum: ['anime', 'cool', 'vip', 'rare', 'premium', 'general'],
    default: 'general'
  },
  
  // Access control
  isPremiumOnly: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  
  // Stats
  totalPurchases: { type: Number, default: 0 },
  
}, { timestamps: true });

module.exports = mongoose.model('ShopItem', shopItemSchema);
