// ================================
// QUIZ ZONE LIFECYCLE HELPERS
// ================================
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const QuizZone = require('../models/QuizZone');

const LEADERBOARD_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const DEFAULT_DURATION_MIN = 30;

const toPlainEntry = (entry) => {
  if (!entry) return {};
  return typeof entry.toObject === 'function' ? entry.toObject() : { ...entry };
};

const sortLeaderboard = (zone) => {
  const list = Array.isArray(zone.leaderboard) ? [...zone.leaderboard] : [];
  list.sort((a, b) => (b.score || 0) - (a.score || 0) || (a.timeTaken || 0) - (b.timeTaken || 0));
  zone.leaderboard = list.slice(0, 3).map((entry, i) => {
    const obj = toPlainEntry(entry);
    obj.rank = i + 1;
    return obj;
  });
};

// Move a scheduled zone to active once its startTime arrives.
const maybeStartZone = async (zone) => {
  if (!zone) return zone;
  if (zone.status === 'scheduled' && zone.startTime && new Date() >= zone.startTime) {
    const duration = Number(zone.duration) > 0 ? Number(zone.duration) : DEFAULT_DURATION_MIN;
    zone.status = 'active';
    zone.endTime = new Date(zone.startTime.getTime() + duration * 60000);
    await zone.save();
  }
  return zone;
};

// End a zone, build final leaderboard and award the prize exactly once.
const finalizeZone = async (zone) => {
  if (!zone) return zone;

  zone.status = 'ended';
  if (!zone.leaderboardExpiresAt) {
    zone.leaderboardExpiresAt = new Date(Date.now() + LEADERBOARD_TTL_MS);
  }
  sortLeaderboard(zone);

  if (!zone.prizeAwarded) {
    // Atomically claim the prize so concurrent pollers/sweeps can't double-award it.
    const claimed = await QuizZone.findOneAndUpdate(
      { _id: zone._id, prizeAwarded: { $ne: true } },
      { $set: { prizeAwarded: true } },
      { new: true }
    );
    if (claimed) {
      zone.prizeAwarded = true;
      const winner = zone.leaderboard[0];
      const days = Number(zone.prizePremiumDays) || 0;
      if (winner && winner.user && days > 0) {
        try {
          const winnerUser = await User.findById(winner.user);
          if (winnerUser) {
            const now = new Date();
            if (winnerUser.isPremium && winnerUser.premiumExpiresAt && winnerUser.premiumExpiresAt > now) {
              winnerUser.premiumExpiresAt = new Date(winnerUser.premiumExpiresAt.getTime() + days * 86400000);
            } else {
              winnerUser.isPremium = true;
              winnerUser.premiumExpiresAt = new Date(now.getTime() + days * 86400000);
            }
            await winnerUser.save();
            await Transaction.create({
              user: winnerUser._id,
              type: 'quiz_prize',
              amount: 0,
              description: `Quiz Zone prize: ${days} days Premium (${zone.title || 'Quiz Zone'})`,
            });
          }
        } catch (err) {
          console.error('Quiz zone prize award failed:', err.message);
        }
      }
    }
  }

  await zone.save();
  return zone;
};

// Finalize an active zone whose endTime has passed.
const maybeEndZone = async (zone) => {
  if (!zone) return zone;
  if (zone.status === 'active' && zone.endTime && new Date() > zone.endTime) {
    await finalizeZone(zone);
  }
  return zone;
};

// Parse admin supplied datetime. Strings without timezone are treated as Bangladesh time (UTC+6).
const parseDateTime = (value) => {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const str = String(value).trim();
  if (!str) return null;
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(str);
  const date = new Date(hasTimezone ? str : `${str}+06:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

module.exports = {
  finalizeZone,
  maybeStartZone,
  maybeEndZone,
  sortLeaderboard,
  parseDateTime,
  LEADERBOARD_TTL_MS,
};
