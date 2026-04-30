// ================================
// CHAT PAGE - JinnChat Style (Fullscreen)
// ================================
import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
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
  const navigate = useNavigate();
  const [socket, setSocket] = useState(null);
  const [status, setStatus] = useState('idle');
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [partnerInfo, setPartnerInfo] = useState(null);
  const [isTyping, setIsTyping] = useState(false);
  const [onlineCount, setOnlineCount] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('spam');
  const [menuOpen, setMenuOpen] = useState(false);
  
  // --- New States for Word Limit ---
  const [wordLimit, setWordLimit] = useState({ used: 0, limit: 2500, remaining: 2500 });
  const [boostLoading, setBoostLoading] = useState(false);

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const inputRef = useRef(null);

  // Fullscreen — body padding remove
  useEffect(() => {
    document.body.style.paddingBottom = '0';
    return () => { document.body.style.paddingBottom = '90px'; };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const s = io(SOCKET_URL, {
      auth: { token: token || '' },
      transports: ['websocket', 'polling'],
    });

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
        text: `You are now connected with ${partnerInfo?.name || 'Anonymous'}! Say hi 👋`,
      }]);
    });

    s.on('receive_message', (message) => {
      setMessages(prev => [...prev, { ...message, isOwn: false }]);
    });

    s.on('message_sent', (message) => {
      setMessages(prev => [...prev, { ...message, isOwn: true }]);
    });

    s.on('partner_left', () => {
      setStatus('disconnected');
      setMessages(prev => [...prev, {
        id: 'sys_left',
        type: 'system',
        text: 'Stranger has left the chat.',
      }]);
    });

    s.on('partner_typing', (typing) => setIsTyping(typing));

    s.on('chat_stopped', () => {
      setStatus('idle');
      setMessages([]);
      setPartnerInfo(null);
    });

    // --- New Socket Listeners ---
    s.on('word_limit_update', (data) => {
      setWordLimit(data);
    });

    s.on('word_limit_reached', (data) => {
      setWordLimit(data);
      toast.error(data.message, { duration: 5000 });
    });

    s.on('error_msg', (msg) => toast.error(msg));

    setSocket(s);
    return () => { s.disconnect(); };
  }, [token]);

  const handleStartSearch = () => { if (socket) socket.emit('start_search'); };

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
    setMessages([]);
    setPartnerInfo(null);
  };

  const handleBack = () => {
    handleStopChat();
    navigate('/');
  };

  // --- Boost Word Limit Function ---
  const handleBoostWordLimit = async () => {
    if (boostLoading) return;
    setBoostLoading(true);
    try {
      const res = await axios.post(`${API}/shop/boost-word-limit`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setWordLimit(prev => ({
        ...prev,
        limit: res.data.newLimit,
        remaining: res.data.newLimit - prev.used
      }));
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to boost');
    } finally {
      setBoostLoading(false);
    }
  };

  const handleSendMessage = (e) => {
    e?.preventDefault();
    if (!inputText.trim() || status !== 'connected') return;
    socket.emit('send_message', { text: inputText.trim() });
    setInputText('');
    socket.emit('typing', false);
    inputRef.current?.focus();
  };

  const handleTyping = (e) => {
    setInputText(e.target.value);
    if (status === 'connected') {
      socket.emit('typing', true);
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => socket.emit('typing', false), 1500);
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

  // ── Idle state ──
  if (status === 'idle') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)' }}>
        <div style={{
          padding: '12px 16px',
          background: 'var(--dark2)',
          borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', gap: 12,
        }}>
          <button onClick={handleBack} style={{
            background: 'none', border: 'none', color: 'var(--purple-light)',
            fontSize: 22, cursor: 'pointer', padding: '0 4px',
          }}>←</button>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 14, color: 'var(--purple-glow)' }}>
            💬 Random Chat
          </span>
        </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
          <div style={{ fontSize: 60 }}>💬</div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--purple-glow)', textAlign: 'center' }}>
            Random Chat
          </h2>
          <p style={{ color: 'var(--text-dim)', textAlign: 'center', fontSize: 14, maxWidth: 280 }}>
            Connect with a random stranger anonymously!
          </p>
          {onlineCount > 0 && (
            <span className="badge badge-online">● {onlineCount} online</span>
          )}
          <button className="btn btn-primary btn-lg" onClick={handleStartSearch}>
            🔍 Start Chat
          </button>
          {!user && (
            <p style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center' }}>
              <Link to="/login" style={{ color: 'var(--purple-light)' }}>Login</Link> to customize your profile
            </p>
          )}
        </div>
      </div>
    );
  }

  // ── Searching state ──
  if (status === 'searching') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)' }}>
        <div style={{
          padding: '12px 16px',
          background: 'var(--dark2)',
          borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={handleBack} style={{
              background: 'none', border: 'none', color: 'var(--purple-light)',
              fontSize: 22, cursor: 'pointer', padding: '0 4px',
            }}>←</button>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, color: 'var(--purple-glow)' }}>💬 Random Chat</div>
              <div style={{ fontSize: 11, color: '#fbbf24' }}>🔍 Searching...</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {onlineCount > 0 && <span className="badge badge-online">{onlineCount} online</span>}
            <button className="btn btn-outline btn-sm" onClick={handleStopChat}
              style={{ color: 'var(--red)', borderColor: 'rgba(239,68,68,0.4)' }}>
              ✕ Cancel
            </button>
          </div>
        </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <div className="spinner" style={{ width: 52, height: 52, borderWidth: 4 }} />
          <p style={{ color: 'var(--text-dim)', fontSize: 15 }}>Finding a stranger for you...</p>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            {onlineCount > 1 ? `${onlineCount} people online` : 'Waiting for someone to join...'}
          </p>
        </div>

        <div style={{ padding: '10px 12px', background: 'var(--dark2)', borderTop: '1px solid var(--border)', display: 'flex', gap: 10 }}>
          <input disabled placeholder="Connect to a stranger to chat" style={{ flex: 1, opacity: 0.4, borderRadius: 12 }} />
          <button className="btn btn-primary" disabled style={{ opacity: 0.4, borderRadius: 12, padding: '10px 18px' }}>Send ➤</button>
        </div>
      </div>
    );
  }

  // ── Connected / Disconnected state ──
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', position: 'relative' }}>

      {/* Header */}
      <div style={{
        padding: '12px 16px',
        background: 'var(--dark2)',
        borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={handleBack} style={{
            background: 'none', border: 'none', color: 'var(--purple-light)',
            fontSize: 22, cursor: 'pointer', padding: '0 4px',
          }}>←</button>

          {partnerInfo?.avatarUrl ? (
            <img src={partnerInfo.avatarUrl} alt={partnerInfo.name}
              style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--border-glow)' }}
            />
          ) : (
            <DefaultAvatar name={partnerInfo?.name || '?'} size={40} />
          )}

          <div>
            <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 6 }}>
              {partnerInfo?.name || 'MYSTERIOUS'}
              {partnerInfo?.isPremium && <span className="badge badge-premium" style={{ fontSize: 9 }}>★</span>}
            </div>
            <div style={{ fontSize: 11, color: status === 'connected' ? 'var(--green)' : 'var(--text-muted)' }}>
              {status === 'connected' ? '● Online' : '○ Disconnected'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {/* Word Limit Indicator - NEW */}
          {user && !user.isPremium && status === 'connected' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{
                background: 'rgba(251,191,36,0.12)',
                border: '1px solid rgba(251,191,36,0.3)',
                borderRadius: 20, padding: '3px 10px',
                fontSize: 11, color: '#fbbf24', fontWeight: 600,
                display: 'flex', alignItems: 'center', gap: 4,
              }}>
                📝 {wordLimit.used} / {wordLimit.limit}
              </div>
              <button
                onClick={handleBoostWordLimit}
                disabled={boostLoading}
                title="Use 2 stones for +150 words"
                style={{
                  background: 'rgba(124,58,237,0.2)',
                  border: '1px solid rgba(124,58,237,0.4)',
                  borderRadius: 20, padding: '3px 10px',
                  fontSize: 11, color: 'var(--purple-light)',
                  fontWeight: 600, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 4,
                  opacity: boostLoading ? 0.5 : 1,
                }}
              >
                🪨 +150w
              </button>
            </div>
          )}

          {/* Premium Unlimited Badge - NEW */}
          {user?.isPremium && status === 'connected' && (
            <div style={{
              background: 'rgba(251,191,36,0.12)',
              border: '1px solid rgba(251,191,36,0.3)',
              borderRadius: 20, padding: '3px 10px',
              fontSize: 11, color: '#fbbf24', fontWeight: 600,
            }}>
              💎 ∞ / ∞
            </div>
          )}

          {onlineCount > 0 && <span className="badge badge-online" style={{ fontSize: 11 }}>{onlineCount} online</span>}
          {status === 'connected' && (
            <button className="btn btn-outline btn-sm" onClick={handleNextStranger}>⏭ Next</button>
          )}
          {status === 'disconnected' && (
            <button className="btn btn-primary btn-sm" onClick={handleStartSearch}>🔍 New Chat</button>
          )}
          <div style={{ position: 'relative' }}>
            <button onClick={() => setMenuOpen(!menuOpen)} style={{
              width: 34, height: 34, borderRadius: 10,
              background: 'rgba(124,58,237,0.15)', border: '1px solid var(--border)',
              color: 'var(--text)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18,
            }}>⋮</button>
            {menuOpen && (
              <div style={{
                position: 'absolute', right: 0, top: '110%',
                background: 'rgba(13,13,24,0.98)', border: '1px solid var(--border-glow)',
                borderRadius: 12, minWidth: 160, padding: 6,
                boxShadow: '0 8px 32px rgba(0,0,0,0.5)', zIndex: 200, backdropFilter: 'blur(20px)',
              }}>
                {partnerInfo?.id && !partnerInfo.isGuest && (
                  <button onClick={() => { setReportOpen(true); setMenuOpen(false); }} style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    width: '100%', padding: '9px 12px', borderRadius: 8,
                    background: 'none', border: 'none', color: 'var(--red)',
                    fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'left',
                  }}>🚩 Report</button>
                )}
                <button onClick={() => { handleStopChat(); setMenuOpen(false); }} style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  width: '100%', padding: '9px 12px', borderRadius: 8,
                  background: 'none', border: 'none', color: 'var(--text-dim)',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'left',
                }}>■ Stop Chat</button>
              </div>
            )}
          </div>
        </div>
        {menuOpen && <div style={{ position: 'fixed', inset: 0, zIndex: 150 }} onClick={() => setMenuOpen(false)} />}
      </div>

      {/* Messages */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '16px',
        display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0,
      }}>
        {messages.map((msg, i) => {
          if (msg.type === 'system') {
            return (
              <div key={msg.id || i} style={{ textAlign: 'center', padding: '8px 0' }}>
                <span style={{
                  background: 'rgba(124,58,237,0.08)', color: 'var(--text-muted)',
                  fontSize: 12, padding: '5px 14px', borderRadius: 100, border: '1px solid var(--border)',
                }}>{msg.text}</span>
              </div>
            );
          }
          return (
            <div key={msg.id || i} style={{
              display: 'flex', justifyContent: msg.isOwn ? 'flex-end' : 'flex-start',
              animation: 'fadeIn 0.2s ease',
            }}>
              <div style={{
                maxWidth: '72%', padding: '10px 14px',
                borderRadius: msg.isOwn ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                background: msg.isOwn ? 'linear-gradient(135deg, var(--purple), var(--purple-light))' : 'rgba(255,255,255,0.06)',
                color: 'var(--text)', fontSize: 14, lineHeight: 1.5, wordBreak: 'break-word',
                border: msg.isOwn ? 'none' : '1px solid var(--border)',
              }}>
                {msg.text}
                <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', marginTop: 4, textAlign: msg.isOwn ? 'right' : 'left' }}>
                  {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                </div>
              </div>
            </div>
          );
        })}

        {isTyping && status === 'connected' && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div style={{ padding: '10px 16px', borderRadius: '18px 18px 18px 4px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                {[0, 0.2, 0.4].map((delay, i) => (
                  <div key={i} style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--text-muted)', animation: `bounce 1s ease-in-out ${delay}s infinite` }} />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <div style={{
        padding: '10px 12px', background: 'var(--dark2)',
        borderTop: '1px solid var(--border)',
        display: 'flex', gap: 10, alignItems: 'center', flexShrink: 0,
      }}>
        <input
          ref={inputRef}
          value={inputText}
          onChange={handleTyping}
          placeholder={status === 'connected' ? 'Type a message...' : 'Connect to a stranger to chat'}
          disabled={status !== 'connected'}
          maxLength={500}
          style={{ flex: 1, opacity: status === 'connected' ? 1 : 0.5, borderRadius: 12 }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) handleSendMessage(e); }}
        />
        <button
          onClick={handleSendMessage}
          className="btn btn-primary"
          disabled={status !== 'connected' || !inputText.trim()}
          style={{ flexShrink: 0, borderRadius: 12, padding: '10px 18px' }}
        >Send ➤</button>
      </div>

      {/* Report Modal */}
      {reportOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}
          onClick={() => setReportOpen(false)}>
          <div className="card card-glow" style={{ maxWidth: 380, width: '100%', padding: 28 }} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-display)', marginBottom: 16, color: 'var(--red)', fontSize: 16 }}>🚩 Report Stranger</h3>
            <label>Reason</label>
            <select value={reportReason} onChange={e => setReportReason(e.target.value)} style={{ marginBottom: 20 }}>
              <option value="spam">Spam</option>
              <option value="harassment">Harassment</option>
              <option value="inappropriate">Inappropriate Content</option>
              <option value="hate_speech">Hate Speech</option>
              <option value="other">Other</option>
            </select>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-primary" style={{ flex: 1, background: 'var(--red)', boxShadow: 'none' }} onClick={handleReport}>Submit</button>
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
