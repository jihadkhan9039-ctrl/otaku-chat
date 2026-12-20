// ================================
// SOCKET.IO CHAT HANDLER
// ================================
const jwt = require('jsonwebtoken');
const User = require('./models/User');

let waitingQueue = [];
let chatPairs = {};
let socketUsers = {};
let blockedWords = [];

const DEFAULT_WORD_LIMIT = 2500;

// ════════════════════════════════════════════════════════
// BLOCKED WORDS
// ════════════════════════════════════════════════════════
const loadBlockedWords = async () => {
  try {
    const Setting = require('./models/Setting');
    const setting = await Setting.findOne({ key: 'blocked_words' });
    if (setting && Array.isArray(setting.value)) {
      blockedWords = setting.value
        .filter(w => typeof w === 'string' && w.trim())
        .map(w => w.trim());
    }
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

const guestUser = (socketId) => ({
  id: 'guest_' + socketId,
  name: 'Anonymous',
  isPremium: false,
  avatarUrl: null,
  isGuest: true,
  chatWordLimit: DEFAULT_WORD_LIMIT,
  chatWordsUsed: 0,
});

const publicPartnerInfo = (u) => ({
  id: u?.id,
  name: u?.name || 'Anonymous',
  isPremium: !!u?.isPremium,
  avatarUrl: u?.avatarUrl || null,
  isGuest: !!u?.isGuest,
});

// ════════════════════════════════════════════════════════
// MAIN SOCKET SETUP
// ════════════════════════════════════════════════════════
const setupSocket = (io) => {
  loadBlockedWords();
  setInterval(loadBlockedWords, 5 * 60 * 1000);

  const cleanupUser = (socketId) => {
    waitingQueue = waitingQueue.filter(id => id !== socketId);

    const partnerId = chatPairs[socketId];
    if (partnerId) {
      delete chatPairs[partnerId];
      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) {
        partnerSocket.sessionId = null;
        partnerSocket.emit('partner_left');
      }
    }

    delete chatPairs[socketId];
    const sock = io.sockets.sockets.get(socketId);
    if (sock) sock.sessionId = null;
  };

  // ── Auth Middleware ──────────────────────────────────
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        socket.user = guestUser(socket.id);
        return next();
      }

      let decoded;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
      } catch {
        return next(new Error('Invalid token'));
      }

      const user = await User.findById(decoded.id)
        .select('-password')
        .populate('equippedAvatar', 'imageUrl');

      if (!user) {
        return next(new Error('Invalid token'));
      }

      if (user.isBanned && user.banExpiresAt && new Date() > user.banExpiresAt) {
        user.isBanned = false;
        user.banReason = '';
        user.banExpiresAt = null;
        await user.save();
      }
      if (user.isBanned) {
        return next(new Error('You are banned'));
      }

      if (user.isPremium && user.premiumExpiresAt && new Date() > user.premiumExpiresAt) {
        user.isPremium = false;
        user.premiumExpiresAt = null;
        await user.save();
      }

      socket.user = {
        id: user._id.toString(),
        name: user.name,
        isPremium: !!user.isPremium,
        avatarUrl: user.customAvatarUrl || user.equippedAvatar?.imageUrl || null,
        isGuest: !!user.isGuest,
        chatWordLimit: user.chatWordLimit || DEFAULT_WORD_LIMIT,
        chatWordsUsed: user.chatWordsUsed || 0,
      };
      next();
    } catch (err) {
      console.error('Socket auth error:', err.message);
      next(new Error('Authentication failed'));
    }
  });

  // ── Connection ───────────────────────────────────────
  io.on('connection', (socket) => {
    console.log(`[Socket] Connected: ${socket.id} (${socket.user.name})`);
    socketUsers[socket.id] = socket.user;

    if (!socket.user.isGuest) {
      User.findByIdAndUpdate(socket.user.id, { isOnline: true }).exec();
    }

    // Reset the per-session word counter before a new chat.
    const resetSessionWords = async () => {
      if (socket.user.isGuest) {
        socket.user.chatWordLimit = DEFAULT_WORD_LIMIT;
        socket.user.chatWordsUsed = 0;
        return;
      }
      try {
        const dbUser = await User.findById(socket.user.id)
          .select('isPremium premiumExpiresAt chatWordLimit chatWordsUsed');
        if (!dbUser) return;

        let premium = !!dbUser.isPremium;
        if (premium && dbUser.premiumExpiresAt && new Date() > dbUser.premiumExpiresAt) {
          premium = false;
          dbUser.isPremium = false;
          dbUser.premiumExpiresAt = null;
          await dbUser.save();
        }

        const limit = dbUser.chatWordLimit || DEFAULT_WORD_LIMIT;
        if ((dbUser.chatWordsUsed || 0) !== 0) {
          await User.updateOne({ _id: dbUser._id }, { $set: { chatWordsUsed: 0 } });
        }

        socket.user.isPremium = premium;
        socket.user.chatWordLimit = limit;
        socket.user.chatWordsUsed = 0;
        socketUsers[socket.id] = socket.user;
      } catch (err) {
        console.error('Reset word count failed:', err.message);
      }
    };

    const emitWordLimit = (sock) => {
      if (sock.user.isPremium) {
        sock.emit('word_limit_update', {
          used: 0, limit: null, remaining: null, isPremium: true, shared: false,
        });
      } else {
        const limit = sock.user.chatWordLimit || DEFAULT_WORD_LIMIT;
        const used = sock.user.chatWordsUsed || 0;
        sock.emit('word_limit_update', {
          used, limit, remaining: Math.max(0, limit - used), isPremium: false, shared: false,
        });
      }
    };

    const beginSearch = async () => {
      cleanupUser(socket.id);
      if (!socket.connected) return;

      await resetSessionWords();

      let partnerId = null;
      while (waitingQueue.length > 0) {
        const candidateId = waitingQueue.shift();
        if (candidateId === socket.id) continue;
        const candidateSocket = io.sockets.sockets.get(candidateId);
        if (!candidateSocket || !candidateSocket.connected) continue;
        if (chatPairs[candidateId]) continue;
        partnerId = candidateId;
        break;
      }

      if (!partnerId) {
        waitingQueue.push(socket.id);
        socket.emit('searching');
        return;
      }

      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (!partnerSocket) {
        waitingQueue.push(socket.id);
        socket.emit('searching');
        return;
      }

      chatPairs[socket.id] = partnerId;
      chatPairs[partnerId] = socket.id;

      socket.emit('chat_connected', {
        partnerId,
        partnerInfo: publicPartnerInfo(partnerSocket.user),
      });
      partnerSocket.emit('chat_connected', {
        partnerId: socket.id,
        partnerInfo: publicPartnerInfo(socket.user),
      });

      emitWordLimit(socket);
      emitWordLimit(partnerSocket);

      for (const sock of [socket, partnerSocket]) {
        if (!sock.user.isGuest) {
          User.findByIdAndUpdate(sock.user.id, { $inc: { totalChats: 1 } }).exec();
        }
      }
    };

    // ─── Start Searching ─────────────────────────────
    socket.on('start_search', () => {
      beginSearch().catch(err => {
        console.error('start_search error:', err.message);
        socket.emit('error_msg', 'Search failed, please try again');
      });
    });

    // ─── Send Message ────────────────────────────────
    socket.on('send_message', (payload = {}) => {
      try {
        const text = payload && typeof payload === 'object' ? payload.text : undefined;
        const partnerId = chatPairs[socket.id];
        if (!partnerId) return socket.emit('error_msg', 'Not in a chat session');

        if (typeof text !== 'string') {
          return socket.emit('error_msg', 'Invalid message');
        }
        const trimmed = text.trim();
        if (!trimmed || trimmed.length > 500) {
          return socket.emit('error_msg', 'Message invalid or too long (max 500 chars)');
        }

        // Word Limit Check (per user session)
        if (!socket.user.isPremium) {
          const limit = socket.user.chatWordLimit || DEFAULT_WORD_LIMIT;
          const currentUsed = socket.user.chatWordsUsed || 0;
          const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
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

          socket.user.chatWordsUsed = newTotal;
          socket.emit('word_limit_update', {
            used: newTotal, limit, remaining: limit - newTotal, isPremium: false, shared: false,
          });
          if (!socket.user.isGuest) {
            User.findByIdAndUpdate(socket.user.id, { $inc: { chatWordsUsed: wordCount } }).exec();
          }
        }

        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (!partnerSocket) {
          cleanupUser(socket.id);
          return socket.emit('partner_left');
        }

        const filteredText = filterText(trimmed);
        const messageId = Date.now() + '_' + Math.random().toString(36).slice(2);
        const message = {
          id: messageId, text: trimmed,
          senderId: socket.id, senderName: socket.user.name,
          timestamp: new Date().toISOString(),
        };

        partnerSocket.emit('receive_message', { ...message, text: filteredText });
        socket.emit('message_sent', message);
      } catch (err) {
        console.error('send_message error:', err.message);
        socket.emit('error_msg', 'Failed to send message');
      }
    });

    // ─── Send Voice ──────────────────────────────────
    socket.on('send_voice', (payload = {}) => {
      try {
        const audioData = payload && typeof payload === 'object' ? payload.audioData : undefined;
        const rawDuration = payload && typeof payload === 'object' ? Number(payload.duration) : 0;
        const partnerId = chatPairs[socket.id];
        if (!partnerId) return socket.emit('error_msg', 'Not in a chat session');

        if (!socket.user.isPremium) {
          return socket.emit('voice_permission_denied', {
            message: 'This feature is available for Premium users only 👑',
          });
        }

        if (typeof audioData !== 'string' || !audioData.startsWith('data:audio/')) {
          return socket.emit('error_msg', 'Invalid voice message');
        }
        if (audioData.length > 1400000) {
          return socket.emit('error_msg', 'Voice message too large (max ~1MB)');
        }

        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (!partnerSocket) {
          cleanupUser(socket.id);
          return socket.emit('partner_left');
        }

        const duration = Number.isFinite(rawDuration)
          ? Math.max(0, Math.min(rawDuration, 300))
          : 0;
        const messageId = Date.now() + '_' + Math.random().toString(36).slice(2);
        const voiceMessage = {
          id: messageId, type: 'voice', audioData,
          duration, senderId: socket.id,
          senderName: socket.user.name, timestamp: new Date().toISOString(),
        };

        partnerSocket.emit('receive_voice', { ...voiceMessage, isOwn: false });
        socket.emit('voice_sent', { ...voiceMessage, isOwn: true });
      } catch (err) {
        console.error('send_voice error:', err.message);
        socket.emit('error_msg', 'Failed to send voice message');
      }
    });

    // ─── Next Stranger ───────────────────────────────
    socket.on('next_stranger', () => {
      beginSearch().catch(err => {
        console.error('next_stranger error:', err.message);
        socket.emit('error_msg', 'Search failed, please try again');
      });
    });

    // ─── Stop Chat ───────────────────────────────────
    socket.on('stop_chat', () => {
      cleanupUser(socket.id);
      socket.emit('chat_stopped');
    });

    // ─── Typing ──────────────────────────────────────
    socket.on('typing', (isTyping) => {
      const partnerId = chatPairs[socket.id];
      if (!partnerId) return;
      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) partnerSocket.emit('partner_typing', !!isTyping);
    });

    // ─── Disconnect ──────────────────────────────────
    socket.on('disconnect', () => {
      console.log(`[Socket] Disconnected: ${socket.id}`);
      cleanupUser(socket.id);
      delete socketUsers[socket.id];
      if (!socket.user.isGuest) {
        const stillOnline = [...io.sockets.sockets.values()].some(
          s => s.id !== socket.id && s.user && s.user.id === socket.user.id
        );
        if (!stillOnline) {
          User.findByIdAndUpdate(socket.user.id, { isOnline: false }).exec();
        }
      }
    });
  });

  // ── Online Count ─────────────────────────────────────
  setInterval(() => {
    const realUsers = [...io.sockets.sockets.values()].length;
    io.emit('online_count', realUsers);
  }, 10000);
};

module.exports = setupSocket;
