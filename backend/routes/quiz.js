// ================================
// QUIZ ROUTES
// ================================
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Quiz = require('../models/Quiz');
const QuizZone = require('../models/QuizZone');
const QuizSubmission = require('../models/QuizSubmission');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const { protect } = require('../middleware/auth');
const { maybeStartZone, maybeEndZone, sortLeaderboard } = require('../utils/quizZone');

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

// ── Bangladesh time (UTC+6) ──────────────────────────────
const todayStr = () => {
  const now = new Date();
  const bd = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  return bd.toISOString().split('T')[0];
};

// ─── Get Today's Daily Quizzes ────────────────────────────
// GET /api/quiz/daily
router.get('/daily', protect, async (req, res) => {
  try {
    if (req.user.isGuest) {
      return res.status(403).json({ message: 'Gmail দিয়ে login করা user রাই quiz করতে পারবে!' });
    }

    const today = todayStr();
    const quizzes = await Quiz.find({
      type: 'daily',
      quizDate: today,
      isActive: true,
    }).sort({ order: 1 });

    const submissions = await QuizSubmission.find({
      user: req.user._id,
      quizDate: today,
    });
    const submissionByQuiz = new Map(
      submissions.map(s => [s.quiz.toString(), s])
    );

    const quizzesWithStatus = quizzes.map(q => {
      const sub = submissionByQuiz.get(q._id.toString());
      return {
        _id: q._id,
        question: q.question,
        options: q.options,
        stoneReward: q.stoneReward,
        isAnswered: !!sub,
        correctAnswer: sub ? q.correctAnswer : undefined,
        userAnswer: sub?.answer,
        isCorrect: sub ? sub.isCorrect : undefined,
        stonesEarned: sub ? sub.stonesEarned : undefined,
      };
    });

    res.json({ quizzes: quizzesWithStatus, today });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load quizzes' });
  }
});

// ─── Submit Daily Quiz Answer ─────────────────────────────
// POST /api/quiz/daily/:id/submit
router.post('/daily/:id/submit', protect, async (req, res) => {
  try {
    if (req.user.isGuest) {
      return res.status(403).json({ message: 'Gmail দিয়ে login করা user রাই quiz করতে পারবে!' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Quiz not found' });
    }

    const { answer } = req.body || {};
    if (!OPTION_KEYS.includes(answer)) {
      return res.status(400).json({ message: 'Invalid answer option (must be A, B, C or D)' });
    }

    const today = todayStr();
    const quiz = await Quiz.findOne({
      _id: req.params.id,
      type: 'daily',
      quizDate: today,
      isActive: true,
    });
    if (!quiz) return res.status(404).json({ message: 'Quiz not found' });

    const existing = await QuizSubmission.findOne({ user: req.user._id, quiz: quiz._id });
    if (existing) return res.status(400).json({ message: 'Already answered this quiz!' });

    const isCorrect = answer === quiz.correctAnswer;
    const stonesEarned = isCorrect ? (Number(quiz.stoneReward) || 0) : 0;

    await QuizSubmission.create({
      user: req.user._id,
      quiz: quiz._id,
      answer,
      isCorrect,
      quizDate: today,
      stonesEarned,
    });

    if (isCorrect && stonesEarned > 0) {
      await User.findByIdAndUpdate(req.user._id, { $inc: { magicalStones: stonesEarned } });
      await Transaction.create({
        user: req.user._id,
        type: 'quiz_reward',
        amount: stonesEarned,
        description: `Daily quiz correct! +${stonesEarned} Magical Stones`,
      });
    }

    res.json({
      isCorrect,
      correctAnswer: quiz.correctAnswer,
      stonesEarned,
      message: isCorrect
        ? `সঠিক উত্তর! 🎉 +${stonesEarned} Magical Stones পেয়েছো!`
        : `ভুল উত্তর! সঠিক ছিল ${quiz.correctAnswer} 😔`,
    });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ message: 'Already answered!' });
    res.status(500).json({ message: 'Failed to submit' });
  }
});

// ─── Get Quiz Zone Status ─────────────────────────────────
// GET /api/quiz/zone
router.get('/zone', protect, async (req, res) => {
  try {
    if (req.user.isGuest) {
      return res.status(403).json({ message: 'Gmail দিয়ে login করা user রাই quiz zone এ participate করতে পারবে!' });
    }

    const now = new Date();
    const zones = await QuizZone.find().sort({ createdAt: -1 }).limit(10);

    if (!zones.length) {
      return res.json({ status: 'inactive', message: 'No events now' });
    }

    for (const z of zones) {
      await maybeStartZone(z);
      await maybeEndZone(z);

      // Clear expired leaderboards and reset ended zones with expired results.
      if (z.leaderboardExpiresAt && now > z.leaderboardExpiresAt) {
        const wasEnded = z.status === 'ended';
        z.leaderboard = [];
        z.leaderboardExpiresAt = null;
        z.prizeAwarded = false;
        if (wasEnded) {
          z.status = 'inactive';
          z.endTime = null;
        }
        await z.save();
      }
    }

    const zone =
      zones.find(z => z.status === 'active') ||
      zones.find(z => z.status === 'scheduled') ||
      zones.find(z => z.status === 'ended' && z.leaderboard?.length > 0) ||
      zones[0];

    if (!zone) {
      return res.json({ status: 'inactive', message: 'No events now' });
    }

    res.json({
      status: zone.status,
      title: zone.title,
      description: zone.description,
      prize: zone.prize,
      startTime: zone.startTime,
      endTime: zone.endTime,
      leaderboard: zone.leaderboard,
      leaderboardExpiresAt: zone.leaderboardExpiresAt,
      totalParticipants: zone.totalParticipants,
      zoneId: zone._id,
      message: zone.status === 'inactive' ? 'No events now' : null,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load zone' });
  }
});

// ─── Get Quiz Zone Questions ──────────────────────────────
router.get('/zone/:zoneId/questions', protect, async (req, res) => {
  try {
    if (req.user.isGuest) {
      return res.status(403).json({ message: 'Gmail দিয়ে login করা user রাই participate করতে পারবে!' });
    }
    if (!mongoose.isValidObjectId(req.params.zoneId)) {
      return res.status(404).json({ message: 'Quiz Zone পাওয়া যায়নি!' });
    }

    const zone = await QuizZone.findById(req.params.zoneId);
    if (!zone) return res.status(404).json({ message: 'Quiz Zone পাওয়া যায়নি!' });

    await maybeStartZone(zone);
    await maybeEndZone(zone);

    if (zone.status !== 'active') {
      return res.status(403).json({ message: 'Quiz Zone এখন active নেই!' });
    }

    const quizzes = await Quiz.find({
      type: 'zone',
      zoneEvent: zone._id,
      isActive: true,
    }).sort({ order: 1 });

    const questions = quizzes.map(q => ({
      _id: q._id,
      question: q.question,
      options: q.options,
      order: q.order,
    }));

    res.json({
      questions,
      zone: { title: zone.title, endTime: zone.endTime, prize: zone.prize },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load questions' });
  }
});

// ─── Submit Quiz Zone Answers ─────────────────────────────
router.post('/zone/:zoneId/submit', protect, async (req, res) => {
  try {
    if (req.user.isGuest) {
      return res.status(403).json({ message: 'Gmail দিয়ে login করা user রাই participate করতে পারবে!' });
    }
    if (!mongoose.isValidObjectId(req.params.zoneId)) {
      return res.status(404).json({ message: 'Quiz Zone পাওয়া যায়নি!' });
    }

    const { answers, timeTaken } = req.body || {};
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
      return res.status(400).json({ message: 'Invalid answers' });
    }

    const zone = await QuizZone.findById(req.params.zoneId);
    if (!zone) return res.status(404).json({ message: 'Quiz Zone পাওয়া যায়নি!' });

    await maybeStartZone(zone);
    await maybeEndZone(zone);
    if (zone.status !== 'active') {
      return res.status(403).json({ message: 'Quiz Zone এখন active নেই!' });
    }

    const existing = await QuizSubmission.findOne({ user: req.user._id, zoneEvent: zone._id });
    if (existing) return res.status(400).json({ message: 'Already submitted!' });

    const quizzes = await Quiz.find({
      type: 'zone',
      zoneEvent: zone._id,
      isActive: true,
    }).sort({ order: 1 });
    if (!quizzes.length) {
      return res.status(400).json({ message: 'এই Quiz Zone এ কোনো প্রশ্ন নেই!' });
    }

    const seconds = Math.max(0, Math.min(Math.round(Number(timeTaken) || 0), 24 * 60 * 60));

    const docs = [];
    let score = 0;
    for (const quiz of quizzes) {
      const raw = answers[quiz._id.toString()];
      const userAnswer = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
      if (!OPTION_KEYS.includes(userAnswer)) continue;

      const isCorrect = userAnswer === quiz.correctAnswer;
      if (isCorrect) score++;
      docs.push({
        user: req.user._id,
        quiz: quiz._id,
        zoneEvent: zone._id,
        answer: userAnswer,
        isCorrect,
        timeTaken: seconds,
        stonesEarned: 0,
      });
    }

    if (!docs.length) {
      return res.status(400).json({ message: 'কমপক্ষে একটা প্রশ্নের উত্তর দাও!' });
    }

    try {
      await QuizSubmission.insertMany(docs, { ordered: true });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(400).json({ message: 'Already submitted!' });
      }
      throw err;
    }

    const existingEntry = zone.leaderboard.find(
      e => e.user && e.user.toString() === req.user._id.toString()
    );
    if (!existingEntry) {
      zone.leaderboard.push({
        user: req.user._id,
        name: req.user.name,
        score,
        timeTaken: seconds,
      });
      zone.totalParticipants += 1;
    }

    sortLeaderboard(zone);
    await zone.save();

    res.json({
      score,
      total: quizzes.length,
      timeTaken: seconds,
      message: `${quizzes.length} টার মধ্যে ${score} টা সঠিক! 🎉`,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit' });
  }
});

module.exports = router;
