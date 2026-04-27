// ================================
// CHAT PAGE - Socket.IO Real-time Chat
// ================================
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import axios from 'axios';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';
const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const DefaultAvatar = ({ name, size = 40 }) => (
  <div className="avatar-default" style={{ width: size, height: size, minWidth: size, fontSize: size * 0.4 }}>
    {name?.[0]?.toUpperCase() || '?'}
  </div>
);

export default function ChatPage() {
  const { user, token } = useAuth();
  const [socket, setSocket] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | searching | connected | stopped
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [partnerInfo, setPartnerInfo] = useState(null);
  const [isTyping, setIsTyping] = useState(false);
  const [onlineCount, setOnlineCount] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('spam');
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // Scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  useEffect(scrollToBottom, [messages]);

  // Connect socket
  useEffect(() => {
    const s = io(SOCKET_URL, {
      auth: { token: token || '' },
      transports: ['websocket', 'polling'],
    });

    s.on('connect', () => console.log('Socket connected'));
    s.on('disconnect', () => console.log('Socket disconnected'));

    s.on('online_count', (count) => setOnlineCount(count));

    s.on('searching', () => {
      setStatus('searching');
      setMessages([]);
      setPartnerInfo(null);
    });

    s.on('chat_connected', ({ partnerId, partnerInfo }) => {
      setStatus('connected');
      setPartnerInfo(partnerInfo);
      setMessages([{
        id: 'sys_connected',
        type: 'system',
        text: `Connected to ${partnerInfo?.name || 'Anonymous'}! Say hi 👋`,
      }]);
      toast.success('Stranger connected!');
    });

    s.on('receive_message', (message) => {
      setMessages(prev => [...prev, { ...message, isOwn: false }]);
    });

    s.on('message_sent', (message) => {
      setMessages(prev => [...prev, { ...message, isOwn: true }]);
    });

    s.on('partner_left', () => {
      setStatus('disconnected');
      setPartnerInfo(null);
      setMessages(prev => [...prev, {
        id: 'sys_left',
        type: 'system',
        text: 'Stranger has left the chat.',
      }]);
      toast('Stranger disconnected', { icon: '👋' });
    });

    s.on('partner_typing', (isTyping) => {
      setIsTyping(isTyping);
    });

    s.on('chat_stopped', () => {
      setStatus('idle');
      setMessages([]);
      setPartnerInfo(null);
    });

    s.on('error_msg', (msg) => toast.error(msg));

    setSocket(s);
    return () => { s.disconnect(); };
  }, [token]);

  const handleStartSearch = () => {
    if (!socket) return;
    socket.emit('start_search');
  };

  const handleNextStranger = () => {
    if (!socket) return;
    socket.emit('next_stranger');
    setStatus('searching');
    setMessages([]);
    setPartnerInfo(null);
  };

  const handleStopChat = () => {
    if (!socket) return;
    socket.emit('stop_chat');
    setStatus('idle');
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!inputText.trim() || status !== 'connected') return;
    socket.emit('send_message', { text: inputText.trim() });
    setInputText('');
    socket.emit('typing', false);
  };

  const handleTyping = (e) => {
    setInputText(e.target.value);
    if (status === 'connected') {
      socket.emit('typing', true);
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('typing', false);
      }, 1500);
    }
  };

  const handleReport = async () => {
    if (!partnerInfo?.id) return;
    try {
      await axios.post(`${API}/reports`, {
        reportedUserId: partnerInfo.id,
        reason: reportReason,
        description: 'Reported during chat session',
      });
      toast.success('Report submitted!');
      setReportOpen(false);
    } catch {
      toast.error('Failed to submit report');
    }
  };

  const statusConfig = {
    idle: { color: 'var(--text-muted)', icon: '⭕', label: 'Not connected' },
    searching: { color: '#fbbf24', icon: '🔍', label: 'Searching...' },
    connected: { color: 'var(--green)', icon: '🟢', label: 'Connected' },
    disconnected: { color: 'var(--red)', icon: '🔴', label: 'Disconnected' },
    stopped: { color: 'var(--text-muted)', icon: '⭕', label: 'Stopped' },
  };

  const currentStatus = statusConfig[status] || statusConfig.idle;

  return (
    <div style={{
      maxWidth: 900,
      margin: '0 auto',
      padding: '24px 16px',
      display: 'flex',
      flexDirection: 'column',
      height: 'calc(100vh - 64px)',
    }}>
      {/* Header */}
      <div className="card" style={{ marginBottom: 16, padding: '16px 20px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--purple-glow)' }}>
              💬 Random Chat
            </h2>
            <span style={{ color: currentStatus.color, fontSize: 13, fontWeight: 600 }}>
              {currentStatus.icon} {currentStatus.label}
            </span>
          </div>
          
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {onlineCount > 0 && (
              <span className="badge badge-online" style={{ fontSize: 12 }}>
                {onlineCount} online
              </span>
            )}

            {status === 'idle' || status === 'disconnected' || status === 'stopped' ? (
              <button className="btn btn-primary btn-sm" onClick={handleStartSearch}>
                🔍 Start Chat
              </button>
            ) : status === 'searching' ? (
              <button className="btn btn-danger btn-sm" onClick={handleStopChat}>
                ✕ Cancel
              </button>
            ) : (
              <>
                <button className="btn btn-outline btn-sm" onClick={handleNextStranger}>
                  ⏭️ Next Stranger
                </button>
                <button className="btn btn-danger btn-sm" onClick={handleStopChat}>
                  ■ Stop
                </button>
                {partnerInfo?.id && !partnerInfo.isGuest && (
                  <button
                    className="btn btn-sm"
                    style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--red)', border: '1px solid rgba(239,68,68,0.3)' }}
                    onClick={() => setReportOpen(true)}
                  >
                    🚩 Report
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Partner info */}
        {partnerInfo && status === 'connected' && (
          <div style={{
            marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', gap: 10,
          }}>
            {partnerInfo.avatarUrl ? (
              <img src={partnerInfo.avatarUrl} alt={partnerInfo.name}
                style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              <DefaultAvatar name={partnerInfo.name} size={32} />
            )}
            <span style={{ fontWeight: 600, fontSize: 14 }}>{partnerInfo.name}</span>
            {partnerInfo.isPremium && (
              <span className="badge badge-premium" style={{ fontSize: 10 }}>★ Premium</span>
            )}
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="card" style={{
        flex: 1, overflowY: 'auto', padding: '16px',
        marginBottom: 12, minHeight: 0,
        background: 'var(--dark)',
        display: 'flex', flexDirection: 'column',
      }}>
        {messages.length === 0 && status === 'idle' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <div style={{ fontSize: 64 }}>💬</div>
            <p style={{ color: 'var(--text-dim)', textAlign: 'center' }}>
              Click <strong style={{ color: 'var(--purple-glow)' }}>Start Chat</strong> to connect with a random stranger!
            </p>
            {!user && (
              <p style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center' }}>
                <Link to="/login" style={{ color: 'var(--purple-light)' }}>Login</Link> to save your chat history and customize your profile.
              </p>
            )}
          </div>
        )}

        {messages.length === 0 && status === 'searching' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
            <div className="spinner" style={{ width: 48, height: 48, borderWidth: 4 }} />
            <p style={{ color: 'var(--text-dim)' }}>Finding a stranger for you...</p>
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              {onlineCount > 1 ? `${onlineCount} people online` : 'Waiting for someone to join...'}
            </p>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {messages.map((msg, i) => {
            if (msg.type === 'system') {
              return (
                <div key={msg.id || i} style={{ textAlign: 'center', padding: '6px 0' }}>
                  <span style={{
                    background: 'rgba(124,58,237,0.1)',
                    color: 'var(--text-muted)',
                    fontSize: 12,
                    padding: '4px 12px',
                    borderRadius: 100,
                    border: '1px solid var(--border)',
                  }}>
                    {msg.text}
                  </span>
                </div>
              );
            }

            return (
              <div key={msg.id || i} style={{
                display: 'flex',
                justifyContent: msg.isOwn ? 'flex-end' : 'flex-start',
                animation: 'fadeIn 0.2s ease',
              }}>
                <div style={{
                  maxWidth: '70%',
                  padding: '10px 14px',
                  borderRadius: msg.isOwn ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                  background: msg.isOwn
                    ? 'linear-gradient(135deg, var(--purple), var(--purple-light))'
                    : 'var(--card2)',
                  color: 'var(--text)',
                  fontSize: 15,
                  lineHeight: 1.5,
                  wordBreak: 'break-word',
                  border: msg.isOwn ? 'none' : '1px solid var(--border)',
                }}>
                  {msg.text}
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 4, textAlign: msg.isOwn ? 'right' : 'left' }}>
                    {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                  </div>
                </div>
              </div>
            );
          })}

          {isTyping && status === 'connected' && (
            <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
              <div style={{
                padding: '10px 16px', borderRadius: '16px 16px 16px 4px',
                background: 'var(--card2)', border: '1px solid var(--border)',
              }}>
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  {[0, 0.2, 0.4].map((delay, i) => (
                    <div key={i} style={{
                      width: 6, height: 6, borderRadius: '50%',
                      background: 'var(--text-muted)',
                      animation: `bounce 1s ease-in-out ${delay}s infinite`,
                    }} />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSendMessage} style={{
        display: 'flex', gap: 10, flexShrink: 0,
      }}>
        <input
          value={inputText}
          onChange={handleTyping}
          placeholder={status === 'connected' ? 'Type a message...' : 'Connect to a stranger to chat'}
          disabled={status !== 'connected'}
          maxLength={500}
          style={{
            flex: 1,
            opacity: status === 'connected' ? 1 : 0.5,
          }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) handleSendMessage(e); }}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={status !== 'connected' || !inputText.trim()}
          style={{ flexShrink: 0 }}
        >
          Send ➤
        </button>
      </form>

      {/* Report Modal */}
      {reportOpen && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1000, padding: 20,
        }}
          onClick={() => setReportOpen(false)}
        >
          <div className="card card-glow" style={{ maxWidth: 400, width: '100%', padding: 32 }}
            onClick={e => e.stopPropagation()}
          >
            <h3 style={{ fontFamily: 'var(--font-display)', marginBottom: 20, color: 'var(--red)' }}>
              🚩 Report Stranger
            </h3>
            <label>Reason</label>
            <select value={reportReason} onChange={e => setReportReason(e.target.value)} style={{ marginBottom: 20 }}>
              <option value="spam">Spam</option>
              <option value="harassment">Harassment</option>
              <option value="inappropriate">Inappropriate Content</option>
              <option value="hate_speech">Hate Speech</option>
              <option value="other">Other</option>
            </select>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-danger" style={{ flex: 1 }} onClick={handleReport}>Submit Report</button>
              <button className="btn btn-outline" onClick={() => setReportOpen(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
      `}</style>
    </div>
  );
}
