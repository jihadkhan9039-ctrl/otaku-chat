// ================================
// PAYMENT REQUEST MODEL
// ================================
const mongoose = require('mongoose');

const paymentRequestSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  
  // What they want to buy
  requestType: {
    type: String,
    enum: ['premium_7days', 'premium_30days', 'stones_pack'],
    required: true
  },
  
  // Amount in Taka
  amountTaka: { type: Number, required: true },
  
  // What admin will grant on approval
  grantStones: { type: Number, default: 0 },
  grantPremiumDays: { type: Number, default: 0 },
  
  // Status
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  
  // WhatsApp transaction reference
  whatsappTxId: { type: String, default: '' },
  userNote: { type: String, default: '' },
  adminNote: { type: String, default: '' },
  
  processedAt: { type: Date, default: null },
  processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  
}, { timestamps: true });

module.exports = mongoose.model('PaymentRequest', paymentRequestSchema);
