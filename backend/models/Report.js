// ================================
// REPORT MODEL
// ================================
const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null = guest
  reported: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reason: {
    type: String,
    enum: ['spam', 'harassment', 'inappropriate', 'hate_speech', 'other'],
    required: true
  },
  description: { type: String, default: '' },
  reportedMessage: { type: String, default: '' }, // কোন message এর জন্য report
  status: {
    type: String,
    enum: ['pending', 'reviewed', 'action_taken', 'dismissed'],
    default: 'pending'
  },
  adminNote: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('Report', reportSchema);
