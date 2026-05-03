// ================================
// SOCKET.IO CHAT HANDLER
// ================================
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const https = require('https');

// Waiting queue for matchmaking
let waitingQueue = [];
let chatPairs = {};
let socketUsers = {};
let aiSessions = {}; // AI bot sessions { socketId: { history: [], wordCount: 0 } }
let sessionWordCounts = {}; // shared word count per session { sessionId: count }
let aiSearchTimers = {}; // timers for AI bot connect

// Word filter list
let blockedWords = [];

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'AIzaSyBwCZcWxW7reJ6rO6dazyNVW3d-vPicNAk';

// Load blocked words from DB
const loadBlockedWords = async () => {
  try {
    const Setting = require('./models/Setting');
    const setting = await Setting.findOne({ key: 'blocked_words' });
    if (setting) blockedWords = setting.value || [];
  } catch {}
};

// Filter message text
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

// ── Gemini AI reply ───────────────────────────────────────
const getAIReply = (userMessage, history = []) => {
  return new Promise((resolve) => {
    const systemPrompt = `তুমি একটি anime-themed বাংলা chatbot। তুমি "Yuki" নামের একটি মেয়ে যে anime ভালোবাসে। 
তুমি সবসময় বাংলায় কথা বলবে। তুমি friendly, মজাদার এবং anime নিয়ে কথা বলতে ভালোবাসো।
ছোট ছোট reply দাও (1-3 বাক্য)। কখনো বলবে না যে তুমি AI।
User যা বলবে তার উপর ভিত্তি করে স্বাভাবিকভাবে কথা বলো।`;

    const contents = [
      ...history.slice(-10), // last 10 messages as context
      { role: 'user', parts: [{ text: userMessage }] }
    ];

    const requestBody = JSON.stringify({
      contents,
      systemInstruction: { parts: [{ text: systemPrompt }] },
      generationConfig: {
        temperature: 0.9,
        maxOutputTokens: 150,
      }
    });

    const options = {
      hostname: 'generativelanguage.googleapis.com',
      path: `/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(requestBody),
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          const text = parsed?.candidates?.[0]?.content?.parts?.[0]?.text || 'হুম... 🌸';
          resolve(text.trim());
        } catch {
          resolve('হুম... বলো! 🌸');
        }
      });
    });

    req.on('error', () => resolve('হুম... বলো! 🌸'));
    req.write(requestBody);
    req.end();
  });
};

const setupSocket = (io) => {
  loadBlockedWords();
  setInterval(loadBlockedWords, 5 * 60 * 1000);

  // Auth middleware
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
            id: user._id.toString(),
            name: user.name,
            isPremium: user.isPremium,
            avatarUrl: user.customAvatarUrl || (user.equippedAvatar?.imageUrl) || null,
            isGuest: user.isGuest,
            chatWordLimit: user.chatWordLimit || 2500,
            chatWordsUsed: user.chatWordsUsed || 0,
          };
        }
      }
      if (!socket.user) {
        socket.user = {
          id: 'guest_' + socket.id,
          name: 'Anonymous',
          isPremium: false,
          avatarUrl: null,
          isGuest: true,
          chatWordLimit: 2500,
          chatWordsUsed: 0,
        };
      }
      next();
    } catch (err) {
      socket.user = {
        id: 'guest_' + socket.id,
        name: 'Anonymous',
        isPremium: false,
        avatarUrl: null,
        isGuest: true,
        chatWordLimit: 2500,
        chatWordsUsed: 0,
      };
      next();
    }
  });

  io.on('connection', (socket) => {
    console.log(`[Socket] Connected: ${socket.id} (${socket.user.name})`);
    socketUsers[socket.id] = socket.user;

    if (!socket.user.isGuest) {
      User.findByIdAndUpdate(socket.user.id, { isOnline: true }).exec();
    }

    // ─── Start Searching ──────────────────────────────────
    socket.on('start_search', async () => {
      cleanupUser(socket.id);

      // Reset word count for new session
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
              used: 0,
              limit: dbUser.isPremium ? null : dbUser.chatWordLimit,
              remaining: dbUser.isPremium ? null : dbUser.chatWordLimit,
              isPremium: dbUser.isPremium,
            });
          }
        } catch (err) {
          console.error('Reset word count failed:', err);
        }
      }

      if (waitingQueue.length > 0) {
        // Real user পাওয়া গেছে
        const partnerId = waitingQueue.shift();
        const partnerSocket = io.sockets.sockets.get(partnerId);

        if (!partnerSocket) {
          socket.emit('searching');
          waitingQueue.push(socket.id);
          startAITimer(socket, io);
          return;
        }

        // AI timer বন্ধ করো
        clearAITimer(socket.id);
        clearAITimer(partnerId);

        // Shared session word count
        const sessionId = `${socket.id}_${partnerId}`;
        sessionWordCounts[sessionId] = 0;
        socket.sessionId = sessionId;
        partnerSocket.sessionId = sessionId;

        chatPairs[socket.id] = partnerId;
        chatPairs[partnerId] = socket.id;

        socket.emit('chat_connected', {
          partnerId,
          partnerInfo: socketUsers[partnerId] || { name: 'Anonymous' }
        });
        partnerSocket.emit('chat_connected', {
          partnerId: socket.id,
          partnerInfo: socket.user
        });

        // Word limit info পাঠাও
        const limit = socket.user.isPremium ? null : 2500;
        socket.emit('word_limit_update', { used: 0, limit, remaining: limit, isPremium: socket.user.isPremium, shared: true });
        partnerSocket.emit('word_limit_update', { used: 0, limit, remaining: limit, isPremium: partnerSocket.user?.isPremium, shared: true });

        if (!socket.user.isGuest) {
          User.findByIdAndUpdate(socket.user.id, { $inc: { totalChats: 1 } }).exec();
        }
      } else {
        waitingQueue.push(socket.id);
        socket.emit('searching');
        // 30 সেকেন্ড পর AI bot connect করবে
        startAITimer(socket, io);
      }
    });

    // ─── Send Message ─────────────────────────────────────
    socket.on('send_message', async ({ text }) => {
      const partnerId = chatPairs[socket.id];
      if (!partnerId) return socket.emit('error_msg', 'Not in a chat session');

      const trimmed = text?.trim() || '';
      if (!trimmed || trimmed.length > 500) {
        return socket.emit('error_msg', 'Message invalid or too long (max 500 chars)');
      }

      // ── AI Bot session হলে AI reply দাও ──
      if (partnerId === 'AI_BOT') {
        const messageId = Date.now() + '_' + Math.random().toString(36).slice(2);
        const message = {
          id: messageId, text: trimmed,
          senderId: socket.id, senderName: socket.user.name,
          timestamp: new Date().toISOString(),
        };
        socket.emit('message_sent', message);

        // AI typing দেখাও
        socket.emit('partner_typing', true);

        const session = aiSessions[socket.id] || { history: [], wordCount: 0 };
        const reply = await getAIReply(trimmed, session.history);

        socket.emit('partner_typing', false);

        // History update
        session.history.push(
          { role: 'user', parts: [{ text: trimmed }] },
          { role: 'model', parts: [{ text: reply }] }
        );
        aiSessions[socket.id] = session;

        const aiMessage = {
          id: Date.now() + '_ai',
          text: reply,
          senderId: 'AI_BOT',
          senderName: 'Yuki 🌸',
          timestamp: new Date().toISOString(),
        };
        socket.emit('receive_message', { ...aiMessage, isOwn: false });
        return;
      }

      // ── Shared Word Limit Check ──
      const sessionId = socket.sessionId;
      if (sessionId && !socket.user.isPremium) {
        const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
        const currentUsed = sessionWordCounts[sessionId] || 0;
        const limit = 2500;
        const newTotal = currentUsed + wordCount;

        if (newTotal > limit) {
          const remaining = Math.max(0, limit - currentUsed);
          return socket.emit('word_limit_reached', {
            used: currentUsed, limit, remaining,
            message: remaining > 0
              ? `এই chat এ মাত্র ${remaining} টা word বাকি! Premium নাও unlimited এর জন্য।`
              : `এই chat এর word limit শেষ! Premium নাও unlimited এর জন্য।`,
          });
        }

        // Update shared count
        sessionWordCounts[sessionId] = newTotal;

        // দুইজনকেই update পাঠাও
        const update = { used: newTotal, limit, remaining: limit - newTotal, isPremium: false, shared: true };
        socket.emit('word_limit_update', update);
        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (partnerSocket) partnerSocket.emit('word_limit_update', update);
      }

      const filteredText = filterText(trimmed);
      const messageId = Date.now() + '_' + Math.random().toString(36).slice(2);
      const message = {
        id: messageId, text: trimmed,
        senderId: socket.id, senderName: socket.user.name,
        timestamp: new Date().toISOString(),
      };
      const filteredMessage = { ...message, text: filteredText };

      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) partnerSocket.emit('receive_message', filteredMessage);
      socket.emit('message_sent', message);
    });

    // ─── Send Voice ───────────────────────────────────────
    socket.on('send_voice', ({ audioData, duration }) => {
      const partnerId = chatPairs[socket.id];
      if (!partnerId || partnerId === 'AI_BOT') return socket.emit('error_msg', 'Not in a chat session');

      if (!socket.user.isPremium) {
        return socket.emit('voice_permission_denied', {
          message: 'This feature is available for Premium users only 👑',
        });
      }

      if (!audioData || audioData.length > 1400000) {
        return socket.emit('error_msg', 'Voice message too large (max ~1MB)');
      }

      const messageId = Date.now() + '_' + Math.random().toString(36).slice(2);
      const voiceMessage = {
        id: messageId, type: 'voice', audioData,
        duration: duration || 0, senderId: socket.id,
        senderName: socket.user.name, timestamp: new Date().toISOString(),
      };

      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) partnerSocket.emit('receive_voice', { ...voiceMessage, isOwn: false });
      socket.emit('voice_sent', { ...voiceMessage, isOwn: true });
    });

    // ─── Next Stranger ────────────────────────────────────
    socket.on('next_stranger', () => {
      const partnerId = chatPairs[socket.id];

      // AI session cleanup
      if (partnerId === 'AI_BOT') {
        delete aiSessions[socket.id];
        delete chatPairs[socket.id];
      } else if (partnerId) {
        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (partnerSocket) {
          partnerSocket.emit('partner_left');
          delete chatPairs[partnerId];
        }
        delete chatPairs[socket.id];
        // Session word count cleanup
        if (socket.sessionId) {
          delete sessionWordCounts[socket.sessionId];
          socket.sessionId = null;
        }
      }

      socket.emit('searching');
      waitingQueue.push(socket.id);
      startAITimer(socket, io);
    });

    // ─── Stop Chat ────────────────────────────────────────
    socket.on('stop_chat', () => {
      cleanupUser(socket.id);
      socket.emit('chat_stopped');
    });

    // ─── Typing ───────────────────────────────────────────
    socket.on('typing', (isTyping) => {
      const partnerId = chatPairs[socket.id];
      if (partnerId && partnerId !== 'AI_BOT') {
        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (partnerSocket) partnerSocket.emit('partner_typing', isTyping);
      }
    });

    // ─── Disconnect ───────────────────────────────────────
    socket.on('disconnect', () => {
      console.log(`[Socket] Disconnected: ${socket.id}`);
      cleanupUser(socket.id);
      delete socketUsers[socket.id];
      if (!socket.user.isGuest) {
        User.findByIdAndUpdate(socket.user.id, { isOnline: false }).exec();
      }
    });

    // ── AI Timer ─────────────────────────────────────────
    function startAITimer(socket, io) {
      clearAITimer(socket.id);
      aiSearchTimers[socket.id] = setTimeout(() => {
        // এখনো queue তে আছে কিনা check করো
        if (waitingQueue.includes(socket.id)) {
          waitingQueue = waitingQueue.filter(id => id !== socket.id);

          // AI Bot connect করো
          chatPairs[socket.id] = 'AI_BOT';
          aiSessions[socket.id] = { history: [], wordCount: 0 };

          socket.emit('chat_connected', {
            partnerId: 'AI_BOT',
            partnerInfo: {
              name: 'Yuki',
              avatarUrl: null,
              isPremium: false,
              isBot: true,
            }
          });

          // AI greeting
          setTimeout(async () => {
            socket.emit('partner_typing', true);
            await new Promise(r => setTimeout(r, 1000));
            socket.emit('partner_typing', false);
            socket.emit('receive_message', {
              id: 'ai_greet',
              text: 'হ্যালো! আমি Yuki 🌸 এখন কোনো stranger নেই, আমার সাথে কথা বলো! তুমি কেমন আছো?',
              senderId: 'AI_BOT',
              senderName: 'Yuki 🌸',
              timestamp: new Date().toISOString(),
              isOwn: false,
            });
          }, 500);
        }
      }, 15000); // 15 seconds
    }

    function clearAITimer(socketId) {
      if (aiSearchTimers[socketId]) {
        clearTimeout(aiSearchTimers[socketId]);
        delete aiSearchTimers[socketId];
      }
    }

    function cleanupUser(socketId) {
      clearAITimer(socketId);
      waitingQueue = waitingQueue.filter(id => id !== socketId);

      const partnerId = chatPairs[socketId];
      if (partnerId === 'AI_BOT') {
        delete aiSessions[socketId];
      } else if (partnerId) {
        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (partnerSocket) {
          partnerSocket.emit('partner_left');
          delete chatPairs[partnerId];
        }
        // Session word count cleanup
        const sock = io.sockets.sockets.get(socketId);
        if (sock?.sessionId) {
          delete sessionWordCounts[sock.sessionId];
        }
      }
      delete chatPairs[socketId];
    }
  });

  setInterval(() => {
    const onlineCount = io.sockets.sockets.size;
    io.emit('online_count', onlineCount);
  }, 10000);
};

module.exports = setupSocket;
