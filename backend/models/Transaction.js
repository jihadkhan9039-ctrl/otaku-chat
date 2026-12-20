// ================================
// TRANSACTION MODEL
// ================================
const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: {
    type: String,
    enum: ['daily_reward', 'shop_purchase', 'premium_purchase', 'admin_grant', 'admin_deduct', 'stone_purchase', 'payment_approval', 'quiz_reward', 'word_boost', 'quiz_prize'],
    required: true
  },
  amount: { type: Number }, // stones amount (positive = credit, negative = debit)
  description: { type: String, default: '' },
  relatedItem: { type: mongoose.Schema.Types.ObjectId, ref: 'ShopItem', default: null },
  
  // For payment requests
  paymentRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'PaymentRequest', default: null },
  
}, { timestamps: true });

module.exports = mongoose.model('Transaction', transactionSchema);
