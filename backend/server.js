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

// ─── Socket.IO Setup ──────────────────────────────────────
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
    credentials: true,
  }
});

// ─── Security Middleware ──────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: 'Too many requests, please slow down!'
});
app.use('/api/', limiter);

// Stricter limit for auth routes
const authLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 200,
});
app.use('/api/auth/', authLimiter);

// ─── Static Files (Uploaded avatars) ─────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─── API Routes ───────────────────────────────────────────
app.use('/api/auth', require('./routes/auth'));
app.use('/api/shop', require('./routes/shop'));
app.use('/api/payment', require('./routes/payment'));
app.use('/api/reports', require('./routes/report'));
app.use('/api/admin', require('./routes/admin'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Otaku Chat API is running!', timestamp: new Date() });
});

// ─── Socket.IO Chat ───────────────────────────────────────
const setupSocket = require('./socket');
setupSocket(io);

// ─── Database Connection ──────────────────────────────────
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB connected');
    
    // Seed default premium plans if none exist
    await seedDefaultData();
    
  } catch (err) {
    console.error('❌ MongoDB connection error:', err);
    process.exit(1);
  }
};

// Seed default data on first run
const seedDefaultData = async () => {
  const PremiumPlan = require('./models/PremiumPlan');
  const count = await PremiumPlan.countDocuments();
  if (count === 0) {
    await PremiumPlan.insertMany([
      { name: '3 Days Premium', days: 3, priceTaka: 20, priceStones: 0, description: 'Perfect for trying premium!' },
      { name: '30 Days Premium', days: 30, priceTaka: 200, priceStones: 250, description: 'Best value!' },
    ]);
    console.log('✅ Default premium plans created');
  }
};

// ─── Start Server ─────────────────────────────────────────
const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`🚀 Otaku Chat server running on port ${PORT}`);
    console.log(`📡 Socket.IO ready`);
    console.log(`🔑 Admin login: ${process.env.ADMIN_USERNAME} / ${process.env.ADMIN_PASSWORD}`);
  });
});

module.exports = { app, io };
