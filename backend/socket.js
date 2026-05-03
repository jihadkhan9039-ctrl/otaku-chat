// ================================
// SOCKET.IO CHAT HANDLER (WITHOUT AI)
// ================================
const jwt = require('jsonwebtoken');
const User = require('./models/User');

let waitingQueue = [];
let chatPairs = {};
let socketUsers = {};
let sessionWordCounts = {};
let blockedWords = [];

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
        const partnerId = waitingQueue.shift();
        const partnerSocket = io.sockets.sockets.get(partnerId);

        if (!partnerSocket) {
          socket.emit('searching');
          waitingQueue.push(socket.id);
          return;
        }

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

        const limit = socket.user.isPremium ? null : 2500;
        socket.emit('word_limit_update', { used: 0, limit, remaining: limit, isPremium: socket.user.isPremium, shared: true });
        partnerSocket.emit('word_limit_update', { used: 0, limit, remaining: limit, isPremium: partnerSocket.user?.isPremium, shared: true });

        if (!socket.user.isGuest) {
          User.findByIdAndUpdate(socket.user.id, { $inc: { totalChats: 1 } }).exec();
        }
      } else {
        waitingQueue.push(socket.id);
        socket.emit('searching');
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

      // Shared Word Limit Check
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
              ? `এই chat এ মাত্র ${remaining} টা word বাকি!`
              : `এই chat এর word limit শেষ! Premium নাও unlimited এর জন্য।`,
          });
        }

        sessionWordCounts[sessionId] = newTotal;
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

      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) partnerSocket.emit('receive_message', { ...message, text: filteredText });
      socket.emit('message_sent', message);
    });

    // ─── Send Voice ───────────────────────────────────────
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
      if (partnerId) {
        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (partnerSocket) {
          partnerSocket.emit('partner_left');
          delete chatPairs[partnerId];
        }
        delete chatPairs[socket.id];
        if (socket.sessionId) {
          delete sessionWordCounts[socket.sessionId];
          socket.sessionId = null;
        }
      }

      socket.emit('searching');
      waitingQueue.push(socket.id);
    });

    // ─── Stop Chat ────────────────────────────────────────
    socket.on('stop_chat', () => {
      cleanupUser(socket.id);
      socket.emit('chat_stopped');
    });

    // ─── Typing ───────────────────────────────────────────
    socket.on('typing', (isTyping) => {
      const partnerId = chatPairs[socket.id];
      if (partnerId) {
        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (partnerSocket) partnerSocket.emit('partner_typing', isTyping);
      }
    });

    // ─── Disconnect ───────────────────────────────────────
    socket.on('disconnect', () => {
      cleanupUser(socket.id);
      delete socketUsers[socket.id];
      if (!socket.user.isGuest) {
        User.findByIdAndUpdate(socket.user.id, { isOnline: false }).exec();
      }
    });

    function cleanupUser(socketId) {
      waitingQueue = waitingQueue.filter(id => id !== socketId);
      const partnerId = chatPairs[socketId];
      if (partnerId) {
        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (partnerSocket) {
          partnerSocket.emit('partner_left');
          delete chatPairs[partnerId];
        }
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
