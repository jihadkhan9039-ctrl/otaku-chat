// ================================
// QUIZ ZONE MODEL
// ================================
const mongoose = require('mongoose');

const quizZoneSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: '' },

  // Status: inactive = no event, scheduled = timer showing, active = live, ended = finished
  status: { type: String, enum: ['inactive', 'scheduled', 'active', 'ended'], default: 'inactive' },

  startTime: { type: Date, default: null }, // scheduled start time
  endTime: { type: Date, default: null },   // auto-calculated: startTime + 30 min
  duration: { type: Number, default: 30 },  // minutes

  // Prize
  prize: { type: String, default: 'Crunchyroll Premium' },
  prizePremiumDays: { type: Number, default: 30 },

  // Leaderboard — top 3 winners (lasts 3 days)
  leaderboard: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String },
    score: { type: Number, default: 0 },
    timeTaken: { type: Number, default: 0 }, // seconds
    rank: { type: Number },
  }],

  leaderboardExpiresAt: { type: Date, default: null }, // 3 days after event ends
  prizeAwarded: { type: Boolean, default: false }, // ensures prize is granted only once

  totalParticipants: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('QuizZone', quizZoneSchema);
