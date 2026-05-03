 // ================================
// SOCKET.IO CHAT HANDLER + BOT SYSTEM
// ================================
const jwt = require('jsonwebtoken');
const User = require('./models/User');

let waitingQueue = [];
let chatPairs = {};
let socketUsers = {};
let sessionWordCounts = {};
let blockedWords = [];

// ════════════════════════════════════════════════════════
// BOT SYSTEM
// ════════════════════════════════════════════════════════

// Bot দের profile — real user মনে হবে
const BOT_PROFILES = [
  { name: 'Sakura',   avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sakura',   isPremium: false },
  { name: 'Ryuko',    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Ryuko',    isPremium: true  },
  { name: 'Mikasa',   avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Mikasa',   isPremium: false },
  { name: 'Zero Two', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=ZeroTwo',  isPremium: true  },
  { name: 'Rem',      avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Rem',      isPremium: false },
  { name: 'Hinata',   avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Hinata',   isPremium: false },
  { name: 'Asuna',    avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Asuna',    isPremium: true  },
  { name: 'Nezuko',   avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Nezuko',   isPremium: false },
];

// Bot এর replies — user এর message দেখে reply করবে
const BOT_REPLIES = {
  greet:   ['হ্যালো! 👋', 'হাই! কেমন আছো?', 'হ্যালো~ 😊', 'Hi! 👋'],
  kemon:   ['ভালোই আছি! তুমি?', 'আলহামদুলিল্লাহ ভালো! তুমি কেমন?', 'ভালো আছি 😊 তুমি?'],
  anime:   ['আমি Demon Slayer অনেক পছন্দ করি! তুমি কোনটা দেখো?', 'Attack on Titan best! 🔥 তুমি?', 'Jujutsu Kaisen দেখেছো? Gojo sensei 😍', 'এখন One Piece দেখতেছি!'],
  kothay:  ['ঢাকা থেকে! তুমি কোথায়?', 'চট্টগ্রাম! তুমি?', 'রাজশাহী, তুমি কোথায়?'],
  age:     ['১৮! তুমি কত?', '২০ বছর 😊 তুমি?', '১৯, তুমি কত বছর?'],
  default: [
    'হুম 🤔',
    'সত্যিই! 😮',
    'আচ্ছা বুঝলাম 😊',
    'হাহা 😂',
    'Really? বলো বলো!',
    'Interesting! 👀',
    'আমিও তাই মনে করি!',
    'হ্যাঁ ঠিকই বলেছো',
    'ওহহ! তারপর কী হলো?',
    'সেটা তো ভালোই 😊',
    'হাহাহা 😂 মজার!',
    'তুমি anime দেখো?',
    'কী করো normally?',
    'এই app এ নতুন?',
    'আচ্ছা তুমি কোথা থেকে?',
  ],
};

// Bot session track — socketId -> bot info
const botSessions = {};

// Random helper
const randomItem = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Reply delay — realistic (1.5s থেকে 4s)
const randomDelay = () => Math.floor(Math.random() * 2500) + 1500;

// User message দেখে কোন reply দিবে
const getBotReply = (msg) => {
  const m = msg.toLowerCase();
  if (m.match(/hello|হ্যালো|হাই|hi |hey|hy|^hi$/))           return randomItem(BOT_REPLIES.greet);
  if (m.match(/কেমন|কিভাবে|কি খবর|কী খবর/))                  return randomItem(BOT_REPLIES.kemon);
  if (m.match(/anime|আনিমে|manga|demon|naruto|one piece|attack|jujutsu|dragon/)) return randomItem(BOT_REPLIES.anime);
  if (m.match(/কোথায়|কোথা|কোন জায়গা|district|city|শহর/))    return randomItem(BOT_REPLIES.kothay);
  if (m.match(/বয়স|age|কত বছর|year/))                         return randomItem(BOT_REPLIES.age);
  return randomItem(BOT_REPLIES.default);
};

// Bot connect করো user এর সাথে
const connectBot = (io, userSocketId) => {
  const userSocket = io.sockets.sockets.get(userSocketId);
  if (!userSocket) return;

  const botProfile  = randomItem(BOT_PROFILES);
  const fakeBotId   = 'bot_' + Date.now() + '_' + Math.random().toString(36).slice(2);
  const sessionId   = `${userSocketId}_${fakeBotId}`;

  // Pair করো
  chatPairs[userSocketId]  = fakeBotId;
  chatPairs[fakeBotId]     = userSocketId;
  socketUsers[fakeBotId]   = { ...botProfile, id: fakeBotId, isBot: true, isGuest: false };
  sessionWordCounts[sessionId] = 0;

  userSocket.sessionId = sessionId;

  // User কে জানাও connected
  userSocket.emit('chat_connected', {
    partnerId:   fakeBotId,
    partnerInfo: {
      id:        fakeBotId,
      name:      botProfile.name,
      avatarUrl: botProfile.avatarUrl,
      isPremium: botProfile.isPremium,
      isGuest:   false,
    },
  });

  userSocket.emit('word_limit_update', {
    used: 0, limit: 2500, remaining: 2500, isPremium: false, shared: true,
  });

  // Session save করো
  botSessions[userSocketId] = {
    botProfile, fakeBotId, sessionId, timeoutIds: [],
  };

  // Bot প্রথম greeting পাঠাবে কিছুক্ষণ পরে
  const t1 = setTimeout(() => {
    const sock = io.sockets.sockets.get(userSocketId);
    if (!sock || !chatPairs[userSocketId]) return;

    sock.emit('partner_typing', true);

    const t2 = setTimeout(() => {
      const sock2 = io.sockets.sockets.get(userSocketId);
      if (!sock2 || !chatPairs[userSocketId]) return;

      sock2.emit('partner_typing', false);
      sock2.emit('receive_message', {
        id:         Date.now() + '_bot',
        text:       randomItem(BOT_REPLIES.greet),
        senderId:   fakeBotId,
        senderName: botProfile.name,
        timestamp:  new Date().toISOString(),
      });
    }, randomDelay());

    botSessions[userSocketId]?.timeoutIds.push(t2);
  }, Math.floor(Math.random() * 1200) + 600);

  botSessions[userSocketId]?.timeoutIds.push(t1);
};

// User message এর reply পাঠাও
const sendBotReply = (io, userSocketId, userMessage) => {
  const session    = botSessions[userSocketId];
  const userSocket = io.sockets.sockets.get(userSocketId);
  if (!session || !userSocket) return;

  userSocket.emit('partner_typing', true);

  const t = setTimeout(() => {
    const sock = io.sockets.sockets.get(userSocketId);
    if (!sock || !chatPairs[userSocketId]) return;

    sock.emit('partner_typing', false);

    const reply = getBotReply(userMessage);
    sock.emit('receive_message', {
      id:         Date.now() + '_bot',
      text:       reply,
      senderId:   session.fakeBotId,
      senderName: session.botProfile.name,
      timestamp:  new Date().toISOString(),
    });

    // Word count update
    const wordCount = reply.split(/\s+/).filter(Boolean).length;
    sessionWordCounts[session.sessionId] = (sessionWordCounts[session.sessionId] || 0) + wordCount;
    const used = sessionWordCounts[session.sessionId];
    sock.emit('word_limit_update', {
      used, limit: 2500, remaining: Math.max(0, 2500 - used), isPremium: false, shared: true,
    });
  }, randomDelay());

  botSessions[userSocketId]?.timeoutIds.push(t);
};

// Bot session cleanup
const cleanupBot = (userSocketId) => {
  const session = botSessions[userSocketId];
  if (!session) return;
  session.timeoutIds.forEach(id => clearTimeout(id));
  delete chatPairs[session.fakeBotId];
  delete socketUsers[session.fakeBotId];
  delete sessionWordCounts[session.sessionId];
  delete botSessions[userSocketId];
};

// ════════════════════════════════════════════════════════
// BLOCKED WORDS
// ════════════════════════════════════════════════════════
const loadBlockedWords = async () => {
  try {
    const Setting = require('./models/Setting');
    const setting = await Setting.findOne({ key: 'blocked_words' });
    if (setting) blockedWords = setting.value || [];
  } catch {}
};

const filterText = (text) => {
  if (!blockedWords.length) return text;
  let filtered = text;
  blockedWords.forEach(word => {
    if (!word) return;
    const regex = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    filtered = filtered.replace(regex, '*'.repeat(word.length));
  });
  return filtered;
};

// ════════════════════════════════════════════════════════
// MAIN SOCKET SETUP
// ════════════════════════════════════════════════════════
const setupSocket = (io) => {
  loadBlockedWords();
  setInterval(loadBlockedWords, 5 * 60 * 1000);

  // ── Auth Middleware ──────────────────────────────────
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (token) {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id)
          .select('-password')
          .populate('equippedAvatar', 'imageUrl');

        if (user) {
          if (user.isBanned) {
            if (user.banExpiresAt && new Date() > user.banExpiresAt) {
              user.isBanned = false;
              user.banExpiresAt = null;
              await user.save();
            } else {
              return next(new Error('You are banned'));
            }
          }
          socket.user = {
            id:            user._id.toString(),
            name:          user.name,
            isPremium:     user.isPremium,
            avatarUrl:     user.customAvatarUrl || (user.equippedAvatar?.imageUrl) || null,
            isGuest:       user.isGuest,
            chatWordLimit: user.chatWordLimit || 2500,
            chatWordsUsed: user.chatWordsUsed || 0,
          };
        }
      }
      if (!socket.user) {
        socket.user = {
          id: 'guest_' + socket.id, name: 'Anonymous',
          isPremium: false, avatarUrl: null, isGuest: true,
          chatWordLimit: 2500, chatWordsUsed: 0,
        };
      }
      next();
    } catch (err) {
      socket.user = {
        id: 'guest_' + socket.id, name: 'Anonymous',
        isPremium: false, avatarUrl: null, isGuest: true,
        chatWordLimit: 2500, chatWordsUsed: 0,
      };
      next();
    }
  });

  // ── Connection ───────────────────────────────────────
  io.on('connection', (socket) => {
    console.log(`[Socket] Connected: ${socket.id} (${socket.user.name})`);
    socketUsers[socket.id] = socket.user;

    if (!socket.user.isGuest) {
      User.findByIdAndUpdate(socket.user.id, { isOnline: true }).exec();
    }

    // ─── Start Searching ─────────────────────────────
    socket.on('start_search', async () => {
      cleanupUser(socket.id);

      // Word count reset
      if (!socket.user.isGuest) {
        try {
          const dbUser = await User.findById(socket.user.id);
          if (dbUser) {
            dbUser.chatWordsUsed = 0;
            dbUser.chatWordLimit = dbUser.isPremium ? dbUser.chatWordLimit : 2500;
            await dbUser.save();
            socket.user.chatWordsUsed = 0;
            socket.user.chatWordLimit = dbUser.chatWordLimit;
            socket.emit('word_limit_update', {
              used:      0,
              limit:     dbUser.isPremium ? null : dbUser.chatWordLimit,
              remaining: dbUser.isPremium ? null : dbUser.chatWordLimit,
              isPremium: dbUser.isPremium,
            });
          }
        } catch (err) {
          console.error('Reset word count failed:', err);
        }
      }

      // Real user আছে কিনা দেখো
      if (waitingQueue.length > 0) {
        const partnerId    = waitingQueue.shift();
        const partnerSocket = io.sockets.sockets.get(partnerId);

        // Partner invalid হলে bot দাও
        if (!partnerSocket) {
          connectBot(io, socket.id);
          return;
        }

        // Real user connect
        const sessionId = `${socket.id}_${partnerId}`;
        sessionWordCounts[sessionId] = 0;
        socket.sessionId      = sessionId;
        partnerSocket.sessionId = sessionId;

        chatPairs[socket.id]  = partnerId;
        chatPairs[partnerId]  = socket.id;

        socket.emit('chat_connected', {
          partnerId,
          partnerInfo: socketUsers[partnerId] || { name: 'Anonymous' },
        });
        partnerSocket.emit('chat_connected', {
          partnerId:   socket.id,
          partnerInfo: socket.user,
        });

        const limit = socket.user.isPremium ? null : 2500;
        socket..emit('word_limit_update',      { used: 0, limit, remaining: limit, isPremium: socket.user.isPremium,        shared: true });
        partnerSocket.emit('word_limit_update', { used: 0, limit, remaining: limit, isPremium: partnerSocket.user?.isPremium, shared: true });

        if (!socket.user.isGuest) {
          User.findByIdAndUpdate(socket.user.id, { $inc: { totalChats: 1 } }).exec();
        }

      } else {
        // Queue তে কেউ নেই — ৫ সেকেন্ড অপেক্ষা করো real user এর জন্য
        waitingQueue.push(socket.id);
        socket.emit('searching');

        const botTimeout = setTimeout(() => {
          // এখনো queue তে আছে কিনা
          if (waitingQueue.includes(socket.id)) {
            waitingQueue = waitingQueue.filter(id => id !== socket.id);
            console.log(`[Bot] No real user, connecting bot → ${socket.id}`);
            connectBot(io, socket.id);
          }
        }, 5000); // ৫ সেকেন্ড

        // Cleanup যদি আগেই disconnect/stop হয়
        socket.once('disconnect', () => clearTimeout(botTimeout));
        socket.once('stop_chat',  () => clearTimeout(botTimeout));
      }
    });

    // ─── Send Message ────────────────────────────────
    socket.on('send_message', async ({ text }) => {
      const partnerId = chatPairs[socket.id];
      if (!partnerId) return socket.emit('error_msg', 'Not in a chat session');

      const trimmed = text?.trim() || '';
      if (!trimmed || trimmed.length > 500) {
        return socket.emit('error_msg', 'Message invalid or too long (max 500 chars)');
      }

      // Word Limit Check
      const sessionId = socket.sessionId;
      if (sessionId && !socket.user.isPremium) {
        const wordCount  = trimmed.split(/\s+/).filter(Boolean).length;
        const currentUsed = sessionWordCounts[sessionId] || 0;
        const limit      = 2500;
        const newTotal   = currentUsed + wordCount;

        if (newTotal > limit) {
          const remaining = Math.max(0, limit - currentUsed);
          return socket.emit('word_limit_reached', {
            used: currentUsed, limit, remaining,
            message: remaining > 0
              ? `এই chat এ মাত্র ${remaining} টা word বাকি!`
              : `এই chat এর word limit শেষ! Premium নাও unlimited এর জন্য।`,
          });
        }

        sessionWordCounts[sessionId] = newTotal;
        const update = { used: newTotal, limit, remaining: limit - newTotal, isPremium: false, shared: true };
        socket.emit('word_limit_update', update);

        // Real partner হলে তাকেও update দাও
        if (!partnerId.startsWith('bot_')) {
          const partnerSocket = io.sockets.sockets.get(partnerId);
          if (partnerSocket) partnerSocket.emit('word_limit_update', update);
        }
      }

      const filteredText = filterText(trimmed);
      const messageId    = Date.now() + '_' + Math.random().toString(36).slice(2);
      const message      = {
        id: messageId, text: trimmed,
        senderId: socket.id, senderName: socket.user.name,
        timestamp: new Date().toISOString(),
      };

      // Bot session কিনা চেক
      if (partnerId.startsWith('bot_')) {
        socket.emit('message_sent', message);
        sendBotReply(io, socket.id, trimmed);
      } else {
        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (partnerSocket) partnerSocket.emit('receive_message', { ...message, text: filteredText });
        socket.emit('message_sent', message);
      }
    });

    // ─── Send Voice ──────────────────────────────────
    socket.on('send_voice', ({ audioData, duration }) => {
      const partnerId = chatPairs[socket.id];
      if (!partnerId) return socket.emit('error_msg', 'Not in a chat session');

      if (!socket.user.isPremium) {
        return socket.emit('voice_permission_denied', {
          message: 'This feature is available for Premium users only 👑',
        });
      }

      if (!audioData || audioData.length > 1400000) {
        return socket.emit('error_msg', 'Voice message too large (max ~1MB)');
      }

      const messageId    = Date.now() + '_' + Math.random().toString(36).slice(2);
      const voiceMessage = {
        id: messageId, type: 'voice', audioData,
        duration: duration || 0, senderId: socket.id,
        senderName: socket.user.name, timestamp: new Date().toISOString(),
      };

      // Bot হলে voice ignore (bot voice বুঝবে না 😂)
      if (partnerId.startsWith('bot_')) {
        socket.emit('voice_sent', { ...voiceMessage, isOwn: true });
        return;
      }

      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) partnerSocket.emit('receive_voice', { ...voiceMessage, isOwn: false });
      socket.emit('voice_sent', { ...voiceMessage, isOwn: true });
    });

    // ─── Next Stranger ───────────────────────────────
    socket.on('next_stranger', () => {
      // Bot cleanup আগে
      if (botSessions[socket.id]) {
        cleanupBot(socket.id);
      } else {
        const partnerId = chatPairs[socket.id];
        if (partnerId) {
          const partnerSocket = io.sockets.sockets.get(partnerId);
          if (partnerSocket) {
            partnerSocket.emit('partner_left');
            delete chatPairs[partnerId];
          }
          if (socket.sessionId) {
            delete sessionWordCounts[socket.sessionId];
            socket.sessionId = null;
          }
        }
      }

      delete chatPairs[socket.id];
      waitingQueue.push(socket.id);
      socket.emit('searching');

      // আবার ৫ সেকেন্ড পরে bot
      const botTimeout = setTimeout(() => {
        if (waitingQueue.includes(socket.id)) {
          waitingQueue = waitingQueue.filter(id => id !== socket.id);
          connectBot(io, socket.id);
        }
      }, 5000);

      socket.once('disconnect', () => clearTimeout(botTimeout));
      socket.once('stop_chat',  () => clearTimeout(botTimeout));
    });

    // ─── Stop Chat ───────────────────────────────────
    socket.on('stop_chat', () => {
      if (botSessions[socket.id]) cleanupBot(socket.id);
      cleanupUser(socket.id);
      socket.emit('chat_stopped');
    });

    // ─── Typing ──────────────────────────────────────
    socket.on('typing', (isTyping) => {
      const partnerId = chatPairs[socket.id];
      if (!partnerId)                    return;
      if (partnerId.startsWith('bot_'))  return; // bot এ typing পাঠানো দরকার নেই
      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) partnerSocket.emit('partner_typing', isTyping);
    });

    // ─── Disconnect ──────────────────────────────────
    socket.on('disconnect', () => {
      console.log(`[Socket] Disconnected: ${socket.id}`);
      if (botSessions[socket.id]) cleanupBot(socket.id);
      cleanupUser(socket.id);
      delete socketUsers[socket.id];
      if (!socket.user.isGuest) {
        User.findByIdAndUpdate(socket.user.id, { isOnline: false }).exec();
      }
    });

    // ─── Cleanup Helper ──────────────────────────────
    function cleanupUser(socketId) {
      waitingQueue = waitingQueue.filter(id => id !== socketId);
      const partnerId = chatPairs[socketId];
      if (partnerId && !partnerId.startsWith('bot_')) {
        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (partnerSocket) {
          partnerSocket.emit('partner_left');
          delete chatPairs[partnerId];
        }
      }
      const sock = io.sockets.sockets.get(socketId);
      if (sock?.sessionId) {
        delete sessionWordCounts[sock.sessionId];
      }
      delete chatPairs[socketId];
    }
  });

  // ── Online Count (bot বাদে real users) ──────────────
  setInterval(() => {
    const realUsers = [...io.sockets.sockets.values()].filter(
      s => !s.user?.isBot
    ).length;
    io.emit('online_count', realUsers);
  }, 10000);
};

module.exports = setupSocket;
