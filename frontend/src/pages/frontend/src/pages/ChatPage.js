// ================================
// CHAT PAGE - JinnChat Style (Fixed Searching State)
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
  const [status, setStatus] = useState('idle'); // idle, searching, connected, disconnected
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [partnerInfo, setPartnerInfo] = useState(null);
  const [isTyping, setIsTyping] = useState(false);
  const [onlineCount, setOnlineCount] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('spam');
  const [menuOpen, setMenuOpen] = useState(false);
  
  const [wordLimit, setWordLimit] = useState({ used: 0, limit: 2500, remaining: 2500 });
  const [boostLoading, setBoostLoading] = useState(false);

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const inputRef = useRef(null);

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
        text: `Connected with ${partnerInfo?.name || 'Stranger'}!`,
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

    s.on('word_limit_update', (data) => setWordLimit(data));
    s.on('word_limit_reached', (data) => {
      setWordLimit(data);
      toast.error(data.message);
    });

    s.on('error_msg', (msg) => toast.error(msg));

    setSocket(s);
    return () => { s.disconnect(); };
  }, [token]);

  const handleStartSearch = () => { if (socket) socket.emit('start_search'); };
  const handleNextStranger = () => { if (socket) socket.emit('next_stranger'); };
  const handleStopChat = () => { if (socket) socket.emit('stop_chat'); };
  const handleBack = () => { handleStopChat(); navigate('/'); };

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

  // 1. IDLE STATE
  if (status === 'idle') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div style={{ fontSize: 60, marginBottom: 10 }}>💬</div>
        <h2 style={{ color: 'var(--purple-glow)', marginBottom: 20 }}>Random Chat</h2>
        <button className="btn btn-primary btn-lg" onClick={handleStartSearch}>🔍 Start Searching</button>
        {onlineCount > 0 && <p style={{ marginTop: 15, color: 'var(--text-dim)' }}>{onlineCount} users online</p>}
      </div>
    );
  }

  // 2. SEARCHING STATE (Fixed: Alada screen loader shoho)
  if (status === 'searching') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)' }}>
        <div style={{ padding: '12px 16px', background: 'var(--dark2)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button onClick={handleBack} style={{ background: 'none', border: 'none', color: 'var(--purple-light)', fontSize: 20 }}>← Back</button>
          <span className="badge badge-online">{onlineCount} online</span>
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20 }}>
          <div className="spinner" style={{ width: 50, height: 50 }}></div>
          <h3 style={{ color: '#fbbf24', animation: 'pulse 1.5s infinite' }}>Searching for a stranger...</h3>
          <button className="btn btn-outline btn-sm" onClick={handleStopChat} style={{ color: 'var(--red)' }}>✕ Cancel</button>
        </div>
      </div>
    );
  }

  // 3. CONNECTED / DISCONNECTED STATE
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', position: 'relative' }}>
      
      {/* Navbar */}
      <div style={{ padding: '10px 12px', background: 'var(--dark2)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
          <button onClick={handleBack} style={{ background: 'none', border: 'none', color: 'var(--purple-light)', fontSize: 20 }}>←</button>
          <div style={{ flexShrink: 0 }}>
            {partnerInfo?.avatarUrl ? (
              <img src={partnerInfo.avatarUrl} alt="" style={{ width: 36, height: 36, borderRadius: '50%', border: '1px solid var(--border-glow)' }} />
            ) : (
              <DefaultAvatar name={partnerInfo?.name || '?'} size={36} />
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {partnerInfo?.name || 'Stranger'} {partnerInfo?.isPremium && '★'}
            </div>
            <div style={{ fontSize: 10, color: status === 'connected' ? 'var(--green)' : 'var(--red)' }}>
              {status === 'connected' ? '● Connected' : '○ Disconnected'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {user && !user.isPremium && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', background: 'rgba(251,191,36,0.08)', padding: '2px 8px', borderRadius: 8, border: '1px solid rgba(251,191,36,0.2)' }}>
              <span style={{ fontSize: 10, color: '#fbbf24', fontWeight: 'bold' }}>{wordLimit.limit - wordLimit.used} left</span>
              <button onClick={handleBoostWordLimit} style={{ background: 'none', border: 'none', color: 'var(--purple-light)', fontSize: 9, textDecoration: 'underline', padding: 0 }}>+Boost</button>
            </div>
          )}
          <button className="btn btn-primary btn-sm" onClick={status === 'connected' ? handleNextStranger : handleStartSearch} style={{ fontSize: 11, height: 32 }}>
            {status === 'connected' ? 'Next' : 'New'}
          </button>
          <button onClick={() => setMenuOpen(!menuOpen)} style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(255,255,255,0.05)', color: 'var(--text)', border: 'none' }}>⋮</button>
        </div>
      </div>

      {/* Messages Section */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {messages.map((msg, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: msg.type === 'system' ? 'center' : (msg.isOwn ? 'flex-end' : 'flex-start') }}>
            <div style={{
              maxWidth: msg.type === 'system' ? '90%' : '75%',
              padding: '10px 14px',
              borderRadius: msg.type === 'system' ? 10 : (msg.isOwn ? '18px 18px 4px 18px' : '18px 18px 18px 4px'),
              background: msg.type === 'system' ? 'rgba(255,255,255,0.03)' : (msg.isOwn ? 'linear-gradient(135deg, var(--purple), var(--purple-light))' : 'rgba(255,255,255,0.06)'),
              fontSize: 14, color: 'var(--text)', border: msg.type === 'system' ? '1px solid var(--border)' : 'none'
            }}>
              {msg.text}
            </div>
          </div>
        ))}
        {isTyping && status === 'connected' && <div style={{ fontSize: 10, color: 'var(--text-dim)', marginLeft: 10 }}>Stranger is typing...</div>}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Section */}
      <div style={{ padding: '10px 12px', background: 'var(--dark2)', borderTop: '1px solid var(--border)', display: 'flex', gap: 8 }}>
        <input
          ref={inputRef}
          value={inputText}
          onChange={handleTyping}
          placeholder={status === 'connected' ? 'Type a message...' : 'Chat ended'}
          disabled={status !== 'connected'}
          style={{ flex: 1, borderRadius: 12, height: 42, padding: '0 12px' }}
          onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
        />
        <button onClick={handleSendMessage} className="btn btn-primary" disabled={status !== 'connected' || !inputText.trim()} style={{ borderRadius: 12, padding: '0 15px' }}>Send</button>
      </div>

      {/* Dropdown Menu */}
      {menuOpen && (
        <div style={{ position: 'absolute', right: 12, top: 60, background: 'var(--dark2)', border: '1px solid var(--border)', borderRadius: 12, padding: 8, zIndex: 100 }}>
          <button onClick={() => { setReportOpen(true); setMenuOpen(false); }} style={{ display: 'block', width: '100%', padding: '8px 12px', color: 'var(--red)', background: 'none', border: 'none', textAlign: 'left' }}>🚩 Report</button>
          <button onClick={() => { handleStopChat(); setMenuOpen(false); }} style={{ display: 'block', width: '100%', padding: '8px 12px', color: 'var(--text)', background: 'none', border: 'none', textAlign: 'left' }}>✕ Stop</button>
        </div>
      )}
      {menuOpen && <div style={{ position: 'fixed', inset: 0, zIndex: 90 }} onClick={() => setMenuOpen(false)} />}
    </div>
  );
}
