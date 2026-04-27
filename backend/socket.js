// ================================
// SOCKET.IO CHAT HANDLER
// ================================
const jwt = require('jsonwebtoken');
const User = require('./models/User');

// Profanity filter (simple word list - replace with 'bad-words' package in production)
const Filter = require('bad-words');
const filter = new Filter();

// Waiting queue for matchmaking
let waitingQueue = [];

// Active chat pairs: { socketId: partnerSocketId }
let chatPairs = {};

// Socket to user mapping
let socketUsers = {};

const setupSocket = (io) => {
  // Auth middleware for sockets
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (token) {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id).select('-password').populate('equippedAvatar', 'imageUrl');
        if (user && !user.isBanned) {
          socket.user = {
            id: user._id.toString(),
            name: user.name,
            isPremium: user.isPremium,
            avatarUrl: user.customAvatarUrl || (user.equippedAvatar?.imageUrl) || null,
            isGuest: user.isGuest,
          };
        }
      }
      // Allow guest (no token)
      if (!socket.user) {
        socket.user = {
          id: 'guest_' + socket.id,
          name: 'Anonymous',
          isPremium: false,
          avatarUrl: null,
          isGuest: true,
        };
      }
      next();
    } catch (err) {
      // Allow connection even with bad token (as guest)
      socket.user = {
        id: 'guest_' + socket.id,
        name: 'Anonymous',
        isPremium: false,
        avatarUrl: null,
        isGuest: true,
      };
      next();
    }
  });

  io.on('connection', (socket) => {
    console.log(`[Socket] Connected: ${socket.id} (${socket.user.name})`);
    socketUsers[socket.id] = socket.user;

    // Update user online status
    if (!socket.user.isGuest) {
      User.findByIdAndUpdate(socket.user.id, { isOnline: true }).exec();
    }

    // ─── Start Searching ──────────────────────────────────
    socket.on('start_search', () => {
      // Remove from any existing state
      cleanupUser(socket.id);

      // Check if someone is waiting
      if (waitingQueue.length > 0) {
        const partnerId = waitingQueue.shift();
        const partnerSocket = io.sockets.sockets.get(partnerId);

        if (!partnerSocket) {
          // Partner disconnected, try again
          socket.emit('searching');
          waitingQueue.push(socket.id);
          return;
        }

        // Match them!
        chatPairs[socket.id] = partnerId;
        chatPairs[partnerId] = socket.id;

        // Notify both
        socket.emit('chat_connected', {
          partnerId,
          partnerInfo: socketUsers[partnerId] || { name: 'Anonymous' }
        });
        partnerSocket.emit('chat_connected', {
          partnerId: socket.id,
          partnerInfo: socket.user
        });

        // Update chat count for logged in users
        if (!socket.user.isGuest) {
          User.findByIdAndUpdate(socket.user.id, { $inc: { totalChats: 1 } }).exec();
        }
      } else {
        // Add to waiting queue
        waitingQueue.push(socket.id);
        socket.emit('searching');
      }
    });

    // ─── Send Message ─────────────────────────────────────
    socket.on('send_message', ({ text }) => {
      const partnerId = chatPairs[socket.id];
      if (!partnerId) {
        return socket.emit('error_msg', 'Not in a chat session');
      }

      // Filter profanity
      let cleanText;
      try {
        cleanText = filter.clean(text?.trim() || '');
      } catch {
        cleanText = text?.trim() || '';
      }

      if (!cleanText || cleanText.length > 500) {
        return socket.emit('error_msg', 'Message invalid or too long (max 500 chars)');
      }

      const message = {
        id: Date.now(),
        text: cleanText,
        senderId: socket.id,
        senderName: socket.user.name,
        timestamp: new Date().toISOString(),
      };

      // Send to partner
      const partnerSocket = io.sockets.sockets.get(partnerId);
      if (partnerSocket) {
        partnerSocket.emit('receive_message', message);
      }

      // Confirm to sender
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

      // Start searching again
      socket.emit('searching');
      waitingQueue.push(socket.id);
    });

    // ─── Stop Chat ────────────────────────────────────────
    socket.on('stop_chat', () => {
      cleanupUser(socket.id);
      socket.emit('chat_stopped');
    });

    // ─── Typing indicator ─────────────────────────────────
    socket.on('typing', (isTyping) => {
      const partnerId = chatPairs[socket.id];
      if (partnerId) {
        const partnerSocket = io.sockets.sockets.get(partnerId);
        if (partnerSocket) {
          partnerSocket.emit('partner_typing', isTyping);
        }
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

    // ─── Helper: Clean up user from queues and pairs ──────
    function cleanupUser(socketId) {
      // Remove from waiting queue
      waitingQueue = waitingQueue.filter(id => id !== socketId);

      // Notify partner if in chat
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

  // Emit online count every 10 seconds
  setInterval(() => {
    const onlineCount = io.sockets.sockets.size;
    io.emit('online_count', onlineCount);
  }, 10000);
};

module.exports = setupSocket;
