// ================================
// OTAKU CHAT - MAIN SERVER
// ================================
require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const server = http.createServer(app);

// ✅ FIX: Render এর জন্য trust proxy
app.set('trust proxy', 1);

// ─── CORS / Allowed Origins ───────────────────────────────
const normalizeOrigin = (value) =>
  typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000,https://otaku-chat.vercel.app')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const isAllowedOrigin = (origin) => {
  // Allow non-browser clients (mobile WebView, curl) and local dev.
  if (!origin || origin === 'null') return true;
  const normalized = normalizeOrigin(origin);
  if (allowedOrigins.includes(normalized)) return true;
  if (/^https:\/\/otaku-chat(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)) return true;
  return false;
};

const corsOptions = {
  origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

// ─── Socket.IO Setup ──────────────────────────────────────
const io = new Server(server, {
  cors: corsOptions,
  allowEIO3: true,
});

// ─── Security Middleware ──────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests, please slow down!'
});
app.use('/api/', limiter);

// Stricter limit for auth routes
const authLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 200,
});
app.use('/api/auth/', authLimiter);

// ─── Static Files ─────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─── API Routes ───────────────────────────────────────────
app.use('/api/auth', require('./routes/auth'));
app.use('/api/shop', require('./routes/shop'));
app.use('/api/payment', require('./routes/payment'));
app.use('/api/reports', require('./routes/report'));
app.use('/api/quiz', require('./routes/quiz')); // ✅ Quiz routes
app.use('/api/admin', require('./routes/admin'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Otaku Chat API is running!', timestamp: new Date() });
});

// Unknown API routes → JSON 404 (instead of Express HTML page)
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'API route not found' });
});

// ─── Global Error Handler ─────────────────────────────────
// Keeps API responses JSON even for malformed bodies / upload errors.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request body is too large' });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ message: 'Invalid JSON body' });
  }
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'Image must be under 5MB' });
  }
  if (err?.name === 'MulterError') {
    return res.status(400).json({ message: err.message || 'Upload failed' });
  }
  if (typeof err?.message === 'string' && /images are allowed/i.test(err.message)) {
    return res.status(400).json({ message: err.message });
  }
  console.error('Unhandled API error:', err?.message || err);
  if (res.headersSent) return res.end();
  res.status(500).json({ message: 'Internal server error' });
});

// ─── Socket.IO Chat ───────────────────────────────────────
const setupSocket = require('./socket');
setupSocket(io);

// ─── Database Connection ──────────────────────────────────
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB connected');
    await seedDefaultData();
  } catch (err) {
    console.error('❌ MongoDB connection error:', err);
    process.exit(1);
  }
};

const seedDefaultData = async () => {
  const PremiumPlan = require('./models/PremiumPlan');
  const count = await PremiumPlan.countDocuments();
  if (count === 0) {
    await PremiumPlan.insertMany([
      { name: '7 Days Premium', days: 7, priceTaka: 20, priceStones: 0, description: 'Perfect for trying premium!' },
      { name: '30 Days Premium', days: 30, priceTaka: 200, priceStones: 250, description: 'Best value!' },
    ]);
    console.log('✅ Default premium plans created');
  }
};

// ─── Quiz Zone Background Sweep ───────────────────────────
// Starts scheduled zones, finalizes expired active zones and awards prizes
// even when no user is polling the quiz endpoints.
const startZoneSweep = () => {
  const QuizZone = require('./models/QuizZone');
  const { maybeStartZone, maybeEndZone } = require('./utils/quizZone');
  let running = false;

  const sweep = async () => {
    if (running) return;
    running = true;
    try {
      const zones = await QuizZone.find({
        $or: [
          { status: 'scheduled', startTime: { $lte: new Date() } },
          { status: 'active', endTime: { $lte: new Date() } },
        ],
      });
      for (const zone of zones) {
        try {
          await maybeStartZone(zone);
          await maybeEndZone(zone);
        } catch (zoneErr) {
          console.error('Zone sweep failed for', zone._id, zoneErr.message);
        }
      }
    } catch (err) {
      console.error('Zone sweep error:', err.message);
    } finally {
      running = false;
    }
  };

  sweep();
  const timer = setInterval(sweep, 60000);
  if (typeof timer.unref === 'function') timer.unref();
};

// ─── Start Server ─────────────────────────────────────────
const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  startZoneSweep();
  server.listen(PORT, () => {
    console.log(`🚀 Otaku Chat server running on port ${PORT}`);
    console.log(`📡 Socket.IO ready`);
    console.log(`🔑 Admin: ${process.env.ADMIN_USERNAME}`);
  });
});

module.exports = { app, io };
