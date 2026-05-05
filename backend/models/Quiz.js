// ================================
// QUIZ MODEL
// ================================
const mongoose = require('mongoose');

const quizSchema = new mongoose.Schema({
  // Daily Quiz or Quiz Zone
  type: { type: String, enum: ['daily', 'zone'], default: 'daily' },

  question: { type: String, required: true },
  options: {
    A: { type: String, required: true },
    B: { type: String, required: true },
    C: { type: String, required: true },
    D: { type: String, required: true },
  },
  correctAnswer: { type: String, enum: ['A', 'B', 'C', 'D'], required: true },
  stoneReward: { type: Number, default: 3 }, // daily quiz reward

  // Daily quiz date
  quizDate: { type: String, default: null }, // 'YYYY-MM-DD'

  // Quiz Zone event reference
  zoneEvent: { type: mongoose.Schema.Types.ObjectId, ref: 'QuizZone', default: null },

  isActive: { type: Boolean, default: true },
  order: { type: Number, default: 0 }, // for ordering in zone
}, { timestamps: true });

module.exports = mongoose.model('Quiz', quizSchema);
