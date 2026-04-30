// ================================
// SOCKET.IO CHAT HANDLER
// ================================
const jwt = require('jsonwebtoken');
const User = require('./models/User');

// Waiting queue for matchmaking
let waitingQueue = [];
let chatPairs = {};
let socketUsers = {};

// Word filter list (admin থেকে আসবে)
let blockedWords = [];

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

const setupSocket = (io) => {
  // Load blocked words initially
  loadBlockedWords();
  // Reload every 5 minutes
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
          // Check temporary ban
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

      // ── Reset word count for new session ──
      if (!socket.user.isGuest) {
        try {
          const dbUser = await User.findById(socket.user.id);
          if (dbUser) {
            dbUser.chatWordsUsed = 0;
            // Reset limit to default 2500 if it was boosted (optional: keep boosts)
            // Remove next line if you want boosts to carry across sessions
            dbUser.chatWordLimit = dbUser.isPremium ? dbUser.chatWordLimit : 2500;
            await dbUser.save();

            socket.user.chatWordsUsed = 0;
            socket.user.chatWordLimit = dbUser.chatWordLimit;

            // Send fresh limit info to client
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

      // ── Word Limit Check (non-guest, non-premium only) ──
      if (!socket.user.isGuest && !socket.user.isPremium) {
        try {
          const dbUser = await User.findById(socket.user.id);
          if (dbUser) {
            const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
            const currentUsed = dbUser.chatWordsUsed || 0;
            const limit = dbUser.chatWordLimit || 2500;
            const newTotal = currentUsed + wordCount;

            if (newTotal > limit) {
              const remaining = Math.max(0, limit - currentUsed);
              return socket.emit('word_limit_reached', {
                used: currentUsed,
                limit,
                remaining,
                message: remaining > 0
                  ? `শুধু ${remaining} টা word বাকি আছে! Premium নাও unlimited এর জন্য অথবা 2 🪨 stone দিয়ে +150 words নাও।`
                  : `Word limit শেষ! Premium নাও unlimited এর জন্য অথবা 2 🪨 stone দিয়ে +150 words নাও।`,
              });
            }

            // Update DB and local socket state
            await User.findByIdAndUpdate(socket.user.id, { chatWordsUsed: newTotal });
            socket.user.chatWordsUsed = newTotal;

            // Send updated stats to client
            socket.emit('word_limit_update', {
              used: newTotal,
              limit,
              remaining: limit - newTotal,
              isPremium: false,
            });
          }
        } catch (err) {
          console.error('Word limit check failed:', err);
          // Don't block the message if DB check fails
        }
      }

      // Filter blocked words
      const filteredText = filterText(trimmed);

      const messageId = Date.now() + '_' + Math.random().toString(36).slice(2);
      const message = {
        id: messageId,
        text: trimmed,           // sender নিজে original দেখবে
        senderId: socket.id,
        senderName: socket.user.name,
        timestamp: new Date().toISOString(),
      };

      const filteredMessage = {
        ...message,
        text: filteredText,      // partner filtered দেখবে
      };

      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) {
        partnerSocket.emit('receive_message', filteredMessage);
      }

      socket.emit('message_sent', message);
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
      console.log(`[Socket] Disconnected: ${socket.id}`);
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
        delete chatPairs[socketId];
      }
    }
  });

  setInterval(() => {
    const onlineCount = io.sockets.sockets.size;
    io.emit('online_count', onlineCount);
  }, 10000);
};

module.exports = setupSocket;
