// ================================
// PREMIUM PLAN MODEL (Admin Configurable)
// ================================
const mongoose = require('mongoose');

const premiumPlanSchema = new mongoose.Schema({
  name: { type: String, required: true }, // e.g. "7 Days Plan"
  days: { type: Number, required: true },
  priceTaka: { type: Number, required: true },
  priceStones: { type: Number, default: 0 }, // 0 = not available for stones
  isActive: { type: Boolean, default: true },
  description: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('PremiumPlan', premiumPlanSchema);
