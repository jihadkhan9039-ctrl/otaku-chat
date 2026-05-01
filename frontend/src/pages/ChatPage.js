// ================================
// CHAT PAGE - UI Fixed (Navbar + PRO Badge)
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
  <div className="avatar-default" style={{ 
    width: size, height: size, minWidth: size, 
    fontSize: size * 0.4, display: 'flex', 
    alignItems: 'center', justifyContent: 'center',
    background: 'var(--purple)', color: '#fff', 
    borderRadius: '50%', fontWeight: 'bold' 
  }}>
    {name?.[0]?.toUpperCase() || '?'}
  </div>
);

// ── Voice Message Player ─────────────────────────────────────
const VoiceMessage = ({ audioData, duration, isOwn }) => {
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(duration || 0);
  const audioRef = useRef(null);
  const intervalRef = useRef(null);
  const blobUrlRef = useRef(null);

  useEffect(() => {
    if (!audioData) return;
    try {
      const base64String = audioData.includes(',') ? audioData.split(',')[1] : audioData;
      const mimeType = audioData.includes('audio/')
        ? audioData.split(';')[0].split(':')[1]
        : 'audio/webm';
      const byteCharacters = atob(base64String);
      const byteNumbers = new Uint8Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) byteNumbers[i] = byteCharacters.charCodeAt(i);
      const blob = new Blob([byteNumbers], { type: mimeType });
      const url = URL.createObjectURL(blob);
      blobUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onloadedmetadata = () => {
        if (audio.duration && isFinite(audio.duration)) setTotalDuration(audio.duration);
      };
      audio.onended = () => { setPlaying(false); setCurrentTime(0); clearInterval(intervalRef.current); };
    } catch (err) { console.error('Voice decode error:', err); }
    return () => {
      clearInterval(intervalRef.current);
      if (audioRef.current) { audioRef.current.pause(); audioRef.current.src = ''; }
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
  }, [audioData]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause(); setPlaying(false); clearInterval(intervalRef.current);
    } else {
      audio.play().then(() => {
        setPlaying(true);
        intervalRef.current = setInterval(() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }, 100);
      }).catch(() => toast.error('Tap again to play'));
    }
  };

  const progress = totalDuration > 0 ? Math.min((currentTime / totalDuration) * 100, 100) : 0;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
      borderRadius: isOwn ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
      background: isOwn ? 'linear-gradient(135deg, var(--purple), var(--purple-light))' : 'rgba(255,255,255,0.06)',
      border: isOwn ? 'none' : '1px solid var(--border)', minWidth: 210, maxWidth: 280,
    }}>
      <button onClick={togglePlay} style={{
        width: 38, height: 38, borderRadius: '50%', flexShrink: 0, border: 'none',
        background: isOwn ? 'rgba(255,255,255,0.25)' : 'rgba(124,58,237,0.35)',
        color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {playing ? '⏸' : '▶'}
      </button>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ height: 5, borderRadius: 4, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
          <div style={{ height: '100%', background: isOwn ? '#fff' : 'var(--purple-light)', width: `${progress}%` }} />
        </div>
      </div>
    </div>
  );
};

// ── Login Required Screen ────────────────────────────────────
const LoginRequired = () => (
  <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
    <div style={{ fontSize: 64, marginBottom: 12 }}>🔐</div>
    <h2 style={{ color: 'var(--purple-glow)', marginBottom: 10 }}>Login Required</h2>
    <Link to="/login" style={{ textDecoration: 'none', width: '100%', maxWidth: 280 }}>
      <button className="btn btn-primary" style={{ width: '100%', padding: '14px' }}>Continue with Gmail</button>
    </Link>
  </div>
);

// ── Main ChatPage ────────────────────────────────────────────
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
  const [wordLimit, setWordLimit] = useState({ used: 0, limit: 2500, remaining: 2500 });
  const [boostLoading, setBoostLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!user && !token) return;
    const s = io(SOCKET_URL, { auth: { token: token || '' } });
    s.on('online_count', (count) => setOnlineCount(count));
    s.on('searching', () => { setStatus('searching'); setMessages([]); setPartnerInfo(null); });
    s.on('chat_connected', ({ partnerInfo }) => {
      setStatus('connected');
      setPartnerInfo(partnerInfo);
      setMessages([{ id: 'sys_c', type: 'system', text: `Connected with ${partnerInfo?.name || 'Stranger'}! 👋` }]);
    });
    s.on('receive_message', (msg) => setMessages(prev => [...prev, { ...msg, isOwn: false }]));
    s.on('message_sent', (msg) => setMessages(prev => [...prev, { ...msg, isOwn: true }]));
    s.on('receive_voice', (v) => setMessages(prev => [...prev, { ...v, isOwn: false }]));
    s.on('voice_sent', (v) => setMessages(prev => [...prev, { ...v, isOwn: true }]));
    s.on('partner_left', () => { setStatus('disconnected'); setMessages(prev => [...prev, { type: 'system', text: 'Stranger left.' }]); });
    s.on('partner_typing', (t) => setIsTyping(t));
    s.on('word_limit_update', (d) => setWordLimit(d));
    setSocket(s);
    return () => s.disconnect();
  }, [token, user]);

  if (!user && !token) return <LoginRequired />;

  const handleSendMessage = () => {
    if (!inputText.trim() || status !== 'connected') return;
    socket.emit('send_message', { text: inputText.trim() });
    setInputText('');
    socket.emit('typing', false);
  };

  const handleNextStranger = () => socket?.emit('next_stranger');
  const handleStartSearch = () => socket?.emit('start_search');
  const handleBack = () => { socket?.emit('stop_chat'); navigate('/'); };

  if (status === 'idle') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <h2 style={{ color: 'var(--purple-glow)' }}>Random Chat</h2>
        <button className="btn btn-primary btn-lg" onClick={handleStartSearch}>🔍 Start Chat</button>
      </div>
    );
  }

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)' }}>
      
      {/* ✅ UI FIXED NAVBAR - Name + PRO Badge Logic */}
      <div style={{
        padding: '10px 14px', background: 'var(--dark2)',
        borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0,
      }}>
        <button onClick={handleBack} style={{ background: 'none', border: 'none', color: 'var(--purple-light)', fontSize: 22 }}>←</button>

        <div style={{ flexShrink: 0 }}>
          {partnerInfo?.avatarUrl ? (
            <img src={partnerInfo.avatarUrl} alt="" style={{ width: 42, height: 42, borderRadius: '50%', border: '1.5px solid var(--purple-glow)', objectFit: 'cover' }} />
          ) : (
            <DefaultAvatar name={partnerInfo?.name || '?'} size={42} />
          )}
        </div>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {partnerInfo?.name || 'Stranger'}
          </div>
          {partnerInfo?.isPremium ? (
            <div style={{ marginTop: 2, background: 'linear-gradient(135deg, #f59e0b, #fbbf24)', color: '#000', fontSize: 9, fontWeight: 900, padding: '1px 6px', borderRadius: 4, width: 'fit-content' }}>PRO</div>
          ) : (
            <div style={{ fontSize: 10, color: status === 'connected' ? 'var(--green)' : 'var(--red)', marginTop: 2 }}>
              {status === 'connected' ? '● Connected' : '○ Offline'}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn btn-primary btn-sm" onClick={status === 'connected' ? handleNextStranger : handleStartSearch} style={{ height: 36, padding: '0 12px', fontSize: 12 }}>
            {status === 'connected' ? '⏭ Next' : '🔍 New'}
          </button>
          <button onClick={() => setMenuOpen(!menuOpen)} style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,0.05)', color: 'var(--text)', border: '1px solid var(--border)' }}>⋮</button>
        </div>
      </div>

      {/* Message Area */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {messages.map((msg, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: msg.isOwn ? 'flex-end' : 'flex-start' }}>
            {msg.type === 'system' ? (
              <span style={{ fontSize: 11, color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)', padding: '4px 12px', borderRadius: 20 }}>{msg.text}</span>
            ) : msg.type === 'voice' ? (
              <VoiceMessage audioData={msg.audioData} duration={msg.duration} isOwn={msg.isOwn} />
            ) : (
              <div style={{ maxWidth: '75%', padding: '10px 14px', borderRadius: 14, background: msg.isOwn ? 'var(--purple)' : 'rgba(255,255,255,0.06)', border: msg.isOwn ? 'none' : '1px solid var(--border)', fontSize: 14 }}>
                {msg.text}
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <div style={{ padding: '10px 12px', background: 'var(--dark2)', borderTop: '1px solid var(--border)', display: 'flex', gap: 8 }}>
        <input
          ref={inputRef}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Type a message..."
          style={{ flex: 1, borderRadius: 12, height: 42, padding: '0 12px' }}
          onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
        />
        <button onClick={handleSendMessage} className="btn btn-primary" style={{ borderRadius: 12, height: 42 }}>Send ➤</button>
      </div>
    </div>
  );
}
