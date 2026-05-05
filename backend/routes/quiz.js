// ================================
// QUIZ ROUTES
// ================================
const express = require('express');
const router = express.Router();
const Quiz = require('../models/Quiz');
const QuizZone = require('../models/QuizZone');
const QuizSubmission = require('../models/QuizSubmission');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const { protect } = require('../middleware/auth');

// ── Helper: today's date string ──────────────────────────
const todayStr = () => new Date().toISOString().split('T')[0];

// ─── Get Today's Daily Quizzes ────────────────────────────
// GET /api/quiz/daily
router.get('/daily', protect, async (req, res) => {
  try {
    // Gmail user only
    if (req.user.isGuest) {
      return res.status(403).json({ message: 'Gmail দিয়ে login করা user রাই quiz করতে পারবে!' });
    }

    const today = todayStr();
    const quizzes = await Quiz.find({
      type: 'daily',
      quizDate: today,
      isActive: true,
    }).sort({ order: 1 });

    // কোন কোন quiz ইতিমধ্যে answer করা হয়েছে
    const submissions = await QuizSubmission.find({
      user: req.user._id,
      quizDate: today,
    });

    const submittedIds = submissions.map(s => s.quiz.toString());

    const quizzesWithStatus = quizzes.map(q => ({
      _id: q._id,
      question: q.question,
      options: q.options,
      stoneReward: q.stoneReward,
      isAnswered: submittedIds.includes(q._id.toString()),
      // correct answer শুধু answered হলে দেখাবে
      correctAnswer: submittedIds.includes(q._id.toString()) ? q.correctAnswer : undefined,
      userAnswer: submissions.find(s => s.quiz.toString() === q._id.toString())?.answer,
    }));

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

    const { answer } = req.body;
    const today = todayStr();

    const quiz = await Quiz.findOne({ _id: req.params.id, type: 'daily', quizDate: today, isActive: true });
    if (!quiz) return res.status(404).json({ message: 'Quiz not found' });

    // Already answered?
    const existing = await QuizSubmission.findOne({ user: req.user._id, quiz: quiz._id });
    if (existing) return res.status(400).json({ message: 'Already answered this quiz!' });

    const isCorrect = answer === quiz.correctAnswer;
    const stonesEarned = isCorrect ? quiz.stoneReward : 0;

    await QuizSubmission.create({
      user: req.user._id,
      quiz: quiz._id,
      answer,
      isCorrect,
      quizDate: today,
      stonesEarned,
    });

    // Stones দাও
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

    // Latest zone event
    const zone = await QuizZone.findOne().sort({ createdAt: -1 });

    if (!zone) {
      return res.json({ status: 'inactive', message: 'No events now' });
    }

    // Auto-check if zone should end
    if (zone.status === 'active' && zone.endTime && new Date() > zone.endTime) {
      zone.status = 'ended';
      await zone.save();
    }

    // Auto-check if scheduled zone should start
    if (zone.status === 'scheduled' && zone.startTime && new Date() >= zone.startTime) {
      zone.status = 'active';
      zone.endTime = new Date(zone.startTime.getTime() + zone.duration * 60 * 1000);
      await zone.save();
    }

    // Leaderboard expired?
    if (zone.leaderboardExpiresAt && new Date() > zone.leaderboardExpiresAt) {
      zone.leaderboard = [];
      zone.status = 'inactive';
      await zone.save();
    }

    const response = {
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
    };

    if (zone.status === 'inactive') {
      response.message = 'No events now';
    }

    res.json(response);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load zone' });
  }
});

// ─── Get Quiz Zone Questions ──────────────────────────────
// GET /api/quiz/zone/:zoneId/questions
router.get('/zone/:zoneId/questions', protect, async (req, res) => {
  try {
    if (req.user.isGuest) {
      return res.status(403).json({ message: 'Gmail দিয়ে login করা user রাই participate করতে পারবে!' });
    }

    const zone = await QuizZone.findById(req.params.zoneId);
    if (!zone || zone.status !== 'active') {
      return res.status(403).json({ message: 'Quiz Zone এখন active নেই!' });
    }

    const quizzes = await Quiz.find({
      type: 'zone',
      zoneEvent: zone._id,
      isActive: true,
    }).sort({ order: 1 });

    // Hide correct answers
    const questions = quizzes.map(q => ({
      _id: q._id,
      question: q.question,
      options: q.options,
      order: q.order,
    }));

    res.json({ questions, zone: { title: zone.title, endTime: zone.endTime, prize: zone.prize } });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load questions' });
  }
});

// ─── Submit Quiz Zone Answers ─────────────────────────────
// POST /api/quiz/zone/:zoneId/submit
router.post('/zone/:zoneId/submit', protect, async (req, res) => {
  try {
    if (req.user.isGuest) {
      return res.status(403).json({ message: 'Gmail দিয়ে login করা user রাই participate করতে পারবে!' });
    }

    const { answers, timeTaken } = req.body;
    // answers = { quizId: 'A', quizId2: 'B', ... }

    const zone = await QuizZone.findById(req.params.zoneId);
    if (!zone || zone.status !== 'active') {
      return res.status(403).json({ message: 'Quiz Zone এখন active নেই!' });
    }

    // Already submitted?
    const existing = await QuizSubmission.findOne({
      user: req.user._id,
      zoneEvent: zone._id,
    });
    if (existing) return res.status(400).json({ message: 'Already submitted!' });

    const quizzes = await Quiz.find({ type: 'zone', zoneEvent: zone._id, isActive: true });

    let score = 0;
    const submissions = [];

    for (const quiz of quizzes) {
      const userAnswer = answers[quiz._id.toString()];
      if (!userAnswer) continue;
      const isCorrect = userAnswer === quiz.correctAnswer;
      if (isCorrect) score++;
      submissions.push({
        user: req.user._id,
        quiz: quiz._id,
        zoneEvent: zone._id,
        answer: userAnswer,
        isCorrect,
        timeTaken: timeTaken || 0,
        stonesEarned: 0,
      });
    }

    // Save all submissions
    for (const sub of submissions) {
      try {
        await QuizSubmission.create(sub);
      } catch {}
    }

    // Update leaderboard
    const existingEntry = zone.leaderboard.find(e => e.user?.toString() === req.user._id.toString());
    if (!existingEntry) {
      zone.leaderboard.push({
        user: req.user._id,
        name: req.user.name,
        score,
        timeTaken: timeTaken || 0,
      });
      zone.totalParticipants += 1;
    }

    // Sort leaderboard: score desc, timeTaken asc
    zone.leaderboard.sort((a, b) => b.score - a.score || a.timeTaken - b.timeTaken);

    // Top 3 only
    zone.leaderboard = zone.leaderboard.slice(0, 3).map((e, i) => ({ ...e, rank: i + 1 }));

    await zone.save();

    res.json({
      score,
      total: quizzes.length,
      message: `${quizzes.length} টার মধ্যে ${score} টা সঠিক! 🎉`,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to submit' });
  }
});

module.exports = router;
