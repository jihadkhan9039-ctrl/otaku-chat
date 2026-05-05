// ================================
// QUIZ SUBMISSION MODEL
// ================================
const mongoose = require('mongoose');

const quizSubmissionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  quiz: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true },
  zoneEvent: { type: mongoose.Schema.Types.ObjectId, ref: 'QuizZone', default: null },

  answer: { type: String, enum: ['A', 'B', 'C', 'D'], required: true },
  isCorrect: { type: Boolean, required: true },
  timeTaken: { type: Number, default: 0 }, // seconds for zone quiz

  // Daily quiz date
  quizDate: { type: String, default: null },

  stonesEarned: { type: Number, default: 0 },
}, { timestamps: true });

// একই user একই quiz এ একবারই submit করতে পারবে
quizSubmissionSchema.index({ user: 1, quiz: 1 }, { unique: true });

module.exports = mongoose.model('QuizSubmission', quizSubmissionSchema);
