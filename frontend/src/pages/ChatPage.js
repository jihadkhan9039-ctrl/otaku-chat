// ================================
// CHAT PAGE - Fixed Navbar + Login Guard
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
      audio.onerror = () => toast.error('Could not play voice message');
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

  const handleSeek = (e) => {
    if (!audioRef.current || !totalDuration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    audioRef.current.currentTime = ratio * totalDuration;
    setCurrentTime(ratio * totalDuration);
  };

  const formatTime = (sec) => {
    const s = Math.floor(sec || 0);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  const progress = totalDuration > 0 ? Math.min((currentTime / totalDuration) * 100, 100) : 0;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '10px 14px',
      borderRadius: isOwn ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
      background: isOwn
        ? 'linear-gradient(135deg, var(--purple), var(--purple-light))'
        : 'rgba(255,255,255,0.06)',
      border: isOwn ? 'none' : '1px solid var(--border)',
      minWidth: 210, maxWidth: 280,
    }}>
      <button onClick={togglePlay} style={{
        width: 38, height: 38, borderRadius: '50%', flexShrink: 0, border: 'none',
        background: isOwn ? 'rgba(255,255,255,0.25)' : 'rgba(124,58,237,0.35)',
        color: '#fff', cursor: 'pointer', fontSize: 15,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {playing ? '⏸' : '▶'}
      </button>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div onClick={handleSeek} style={{
          height: 5, borderRadius: 4, cursor: 'pointer',
          background: isOwn ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)',
          overflow: 'hidden',
        }}>
          <div style={{
            height: '100%', borderRadius: 4, pointerEvents: 'none',
            background: isOwn ? 'rgba(255,255,255,0.9)' : 'var(--purple-light)',
            width: `${progress}%`, transition: 'width 0.1s linear',
          }} />
        </div>
        <div style={{
          fontSize: 10, color: isOwn ? 'rgba(255,255,255,0.65)' : 'var(--text-muted)',
          display: 'flex', justifyContent: 'space-between',
        }}>
          <span>🎤 Voice</span>
          <span>{playing ? formatTime(currentTime) : formatTime(totalDuration)}</span>
        </div>
      </div>
    </div>
  );
};

// ── Login Required Screen ────────────────────────────────────
const LoginRequired = () => (
  <div style={{
    height: '100vh', display: 'flex', flexDirection: 'column',
    background: 'var(--black)', alignItems: 'center', justifyContent: 'center',
    padding: 24, textAlign: 'center',
  }}>
    <div style={{ fontSize: 64, marginBottom: 12 }}>🔐</div>
    <h2 style={{
      color: 'var(--purple-glow)', marginBottom: 10,
      fontFamily: 'var(--font-display)', fontSize: 22,
    }}>
      Login Required
    </h2>
    <p style={{ color: 'var(--text-dim)', marginBottom: 6, fontSize: 14, maxWidth: 280 }}>
      You need to be logged in to use Random Chat.
    </p>
    <p style={{ color: 'var(--text-muted)', marginBottom: 28, fontSize: 13 }}>
      Login with Gmail or Guest account to start chatting!
    </p>

    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: 280 }}>
      {/* Gmail Login */}
      <Link to="/login" style={{ textDecoration: 'none' }}>
        <button style={{
          width: '100%', padding: '13px 20px', borderRadius: 14,
          background: 'linear-gradient(135deg, #4285F4, #34A853)',
          border: 'none', color: '#fff', fontSize: 14, fontWeight: 700,
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          boxShadow: '0 4px 20px rgba(66,133,244,0.35)',
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="white">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          Continue with Gmail
        </button>
      </Link>

      {/* Guest Login */}
      <Link to="/guest-login" style={{ textDecoration: 'none' }}>
        <button style={{
          width: '100%', padding: '13px 20px', borderRadius: 14,
          background: 'rgba(124,58,237,0.15)',
          border: '1px solid rgba(124,58,237,0.4)', color: 'var(--purple-light)',
          fontSize: 14, fontWeight: 700, cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
        }}>
          👤 Continue as Guest
        </button>
      </Link>
    </div>

    <p style={{ marginTop: 20, color: 'var(--text-muted)', fontSize: 11 }}>
      Guest accounts have limited features.{' '}
      <Link to="/login" style={{ color: 'var(--purple-light)' }}>Login</Link> for full access.
    </p>
  </div>
);

// ── Main ChatPage ────────────────────────────────────────────
export default function ChatPage() {
  const { user, token } = useAuth();
  const navigate = useNavigate();

  // ✅ LOGIN GUARD — login না থাকলে LoginRequired দেখাও
  if (!user && !token) {
    return <LoginRequired />;
  }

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
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const elapsedRef = useRef(0);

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
    s.on('searching', () => { setStatus('searching'); setMessages([]); setPartnerInfo(null); });
    s.on('chat_connected', ({ partnerId, partnerInfo }) => {
      setStatus('connected');
      setPartnerInfo(partnerInfo);
      setMessages([{
        id: 'sys_connected', type: 'system',
        text: `You are now connected with ${partnerInfo?.name || 'Stranger'}! Say hi 👋`,
      }]);
    });
    s.on('receive_message', (message) => setMessages(prev => [...prev, { ...message, isOwn: false }]));
    s.on('message_sent', (message) => setMessages(prev => [...prev, { ...message, isOwn: true }]));
    s.on('receive_voice', (voiceMsg) => setMessages(prev => [...prev, { ...voiceMsg, isOwn: false }]));
    s.on('voice_sent', (voiceMsg) => setMessages(prev => [...prev, { ...voiceMsg, isOwn: true }]));
    s.on('voice_permission_denied', ({ message }) => toast.error(message, { duration: 4000, icon: '👑' }));
    s.on('partner_left', () => {
      setStatus('disconnected');
      setMessages(prev => [...prev, { id: 'sys_left', type: 'system', text: 'Stranger has left the chat.' }]);
    });
    s.on('partner_typing', (typing) => setIsTyping(typing));
    s.on('chat_stopped', () => { setStatus('idle'); setMessages([]); setPartnerInfo(null); });
    s.on('word_limit_update', (data) => setWordLimit(data));
    s.on('word_limit_reached', (data) => { setWordLimit(data); toast.error(data.message, { duration: 5000 }); });
    s.on('error_msg', (msg) => toast.error(msg));

    setSocket(s);
    return () => { s.disconnect(); };
  }, [token]);

  // ── Voice Recording ──────────────────────────────────────
  const startRecording = async () => {
    if (!user?.isPremium) { toast.error('This feature is available for Premium users only 👑', { duration: 4000 }); return; }
    if (status !== 'connected' || isRecording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType =
        MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' :
        MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' :
        MediaRecorder.isTypeSupported('audio/ogg') ? 'audio/ogg' : '';
      const options = mimeType ? { mimeType } : {};
      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      elapsedRef.current = 0;
      mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data); };
      mediaRecorder.onstop = () => {
        const finalMime = mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: finalMime });
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64Audio = reader.result;
          if (socket && base64Audio) socket.emit('send_voice', { audioData: base64Audio, duration: elapsedRef.current });
        };
        reader.readAsDataURL(audioBlob);
        stream.getTracks().forEach(track => track.stop());
        setRecordingTime(0);
      };
      mediaRecorder.start(100);
      setIsRecording(true);
      recordingTimerRef.current = setInterval(() => {
        elapsedRef.current += 1;
        setRecordingTime(elapsedRef.current);
        if (elapsedRef.current >= 60) stopRecording();
      }, 1000);
    } catch (err) { console.error('Mic error:', err); toast.error('Microphone access denied!'); }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      clearInterval(recordingTimerRef.current);
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleStartSearch = () => { if (socket) socket.emit('start_search'); };
  const handleNextStranger = () => { if (socket) socket.emit('next_stranger'); };
  const handleStopChat = () => { if (socket) socket.emit('stop_chat'); };
  const handleBack = () => { handleStopChat(); navigate('/'); };

  const handleBoostWordLimit = async () => {
    if (boostLoading) return;
    setBoostLoading(true);
    try {
      const res = await axios.post(`${API}/shop/boost-word-limit`, {}, { headers: { Authorization: `Bearer ${token}` } });
      setWordLimit(prev => ({ ...prev, limit: res.data.newLimit, remaining: res.data.newLimit - prev.used }));
      toast.success(res.data.message);
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to boost'); }
    finally { setBoostLoading(false); }
  };

  const handleSendMessage = () => {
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
      }, { headers: { Authorization: `Bearer ${token}` } });
      toast.success('Report submitted!');
      setReportOpen(false);
    } catch { toast.error('Failed to submit report'); }
  };

  // ── IDLE ─────────────────────────────────────────────────
  if (status === 'idle') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div style={{ fontSize: 60, marginBottom: 10 }}>💬</div>
        <h2 style={{ color: 'var(--purple-glow)', marginBottom: 8, fontFamily: 'var(--font-display)' }}>Random Chat</h2>
        <p style={{ color: 'var(--text-dim)', marginBottom: 20, fontSize: 13 }}>Connect with a random stranger anonymously!</p>
        {onlineCount > 0 && <span className="badge badge-online" style={{ marginBottom: 16 }}>● {onlineCount} online</span>}
        <button className="btn btn-primary btn-lg" onClick={handleStartSearch}>🔍 Start Chat</button>
      </div>
    );
  }

  // ── SEARCHING ────────────────────────────────────────────
  if (status === 'searching') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)' }}>
        <div style={{
          padding: '12px 16px', background: 'var(--dark2)',
          borderBottom: '1px solid var(--border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <button onClick={handleBack} style={{ background: 'none', border: 'none', color: 'var(--purple-light)', fontSize: 20, cursor: 'pointer' }}>← Back</button>
          {onlineCount > 0 && <span className="badge badge-online">{onlineCount} online</span>}
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20 }}>
          <div className="spinner" style={{ width: 50, height: 50 }} />
          <h3 style={{ color: '#fbbf24' }}>Searching for a stranger...</h3>
          <button className="btn btn-outline btn-sm" onClick={handleStopChat} style={{ color: 'var(--red)', borderColor: 'rgba(239,68,68,0.4)' }}>✕ Cancel</button>
        </div>
      </div>
    );
  }

  // ── CONNECTED / DISCONNECTED ─────────────────────────────
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', position: 'relative' }}>

      {/* ✅ FIXED HEADER / NAVBAR */}
      <div style={{
        padding: '8px 12px',
        background: 'var(--dark2)',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        flexShrink: 0,
      }}>

        {/* Back Button */}
        <button onClick={handleBack} style={{
          background: 'none', border: 'none', color: 'var(--purple-light)',
          fontSize: 20, cursor: 'pointer', flexShrink: 0, padding: '0 4px',
        }}>←</button>

        {/* Avatar */}
        <div style={{ flexShrink: 0 }}>
          {partnerInfo?.avatarUrl ? (
            <img src={partnerInfo.avatarUrl} alt="" style={{
              width: 36, height: 36, borderRadius: '50%',
              border: '1px solid var(--border-glow)', objectFit: 'cover',
            }} />
          ) : (
            <DefaultAvatar name={partnerInfo?.name || '?'} size={36} />
          )}
        </div>

        {/* Name + Status — flex: 1 with minWidth: 0 so it shrinks properly */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 5,
            overflow: 'hidden',
          }}>
            {/* Name — truncate করবে কিন্তু পুরো space নেবে */}
            <span style={{
              fontWeight: 700, fontSize: 14, color: 'var(--text)',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              minWidth: 0,
            }}>
              {partnerInfo?.name || 'Stranger'}
            </span>

            {/* ✅ Premium badge — name এর পাশে, সবসময় visible */}
            {partnerInfo?.isPremium && (
              <span style={{
                flexShrink: 0,
                background: 'linear-gradient(135deg, #f59e0b, #fbbf24)',
                color: '#000',
                fontSize: 9,
                fontWeight: 800,
                padding: '2px 6px',
                borderRadius: 20,
                letterSpacing: '0.03em',
                whiteSpace: 'nowrap',
              }}>
                ★ PRO
              </span>
            )}
          </div>

          {/* Status */}
          <div style={{
            fontSize: 10,
            color: status === 'connected' ? 'var(--green)' : 'var(--red)',
            marginTop: 1,
          }}>
            {status === 'connected' ? '● Connected' : '○ Disconnected'}
          </div>
        </div>

        {/* Right Side Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>

          {/* Word Limit Badge — non-premium user */}
          {user && !user.isPremium && status === 'connected' && (
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              background: 'rgba(251,191,36,0.08)', padding: '3px 8px',
              borderRadius: 8, border: '1px solid rgba(251,191,36,0.25)',
            }}>
              <span style={{ fontSize: 10, color: '#fbbf24', fontWeight: 'bold', lineHeight: 1.3, whiteSpace: 'nowrap' }}>
                📝 {wordLimit.used}/{wordLimit.limit}
              </span>
              <button
                onClick={handleBoostWordLimit}
                disabled={boostLoading}
                style={{
                  background: 'none', border: 'none', color: 'var(--purple-light)',
                  fontSize: 9, textDecoration: 'underline', padding: 0, cursor: 'pointer',
                  opacity: boostLoading ? 0.5 : 1, whiteSpace: 'nowrap',
                }}
              >
                🪨 +150w (2 stones)
              </button>
            </div>
          )}

          {/* ✅ Premium Infinity Badge — premium user দের জন্য */}
          {user?.isPremium && status === 'connected' && (
            <div style={{
              background: 'linear-gradient(135deg, rgba(251,191,36,0.15), rgba(245,158,11,0.1))',
              padding: '4px 10px', borderRadius: 8,
              border: '1px solid rgba(251,191,36,0.35)',
              fontSize: 11, color: '#fbbf24', fontWeight: 800,
              display: 'flex', alignItems: 'center', gap: 4,
              whiteSpace: 'nowrap',
            }}>
              💎 Otaku Premium
            </div>
          )}

          {/* Next Button */}
          <button
            className="btn btn-primary btn-sm"
            onClick={status === 'connected' ? handleNextStranger : handleStartSearch}
            style={{ fontSize: 11, height: 32, padding: '0 10px', whiteSpace: 'nowrap' }}
          >
            {status === 'connected' ? '⏭ Next' : '🔍 New'}
          </button>

          {/* Menu Button */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            style={{
              width: 32, height: 32, borderRadius: 8, cursor: 'pointer',
              background: 'rgba(255,255,255,0.05)', color: 'var(--text)',
              border: '1px solid var(--border)', fontSize: 16, flexShrink: 0,
            }}
          >⋮</button>
        </div>
      </div>

      {/* Messages */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '16px',
        display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0,
      }}>
        {messages.map((msg, i) => {
          if (msg.type === 'system') {
            return (
              <div key={msg.id || i} style={{ textAlign: 'center', padding: '6px 0' }}>
                <span style={{
                  background: 'rgba(124,58,237,0.08)', color: 'var(--text-muted)',
                  fontSize: 12, padding: '5px 14px', borderRadius: 100, border: '1px solid var(--border)',
                }}>{msg.text}</span>
              </div>
            );
          }
          if (msg.type === 'voice') {
            return (
              <div key={msg.id || i} style={{ display: 'flex', justifyContent: msg.isOwn ? 'flex-end' : 'flex-start' }}>
                <VoiceMessage audioData={msg.audioData} duration={msg.duration} isOwn={msg.isOwn} />
              </div>
            );
          }
          return (
            <div key={msg.id || i} style={{ display: 'flex', justifyContent: msg.isOwn ? 'flex-end' : 'flex-start' }}>
              <div style={{
                maxWidth: '75%', padding: '10px 14px',
                borderRadius: msg.isOwn ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                background: msg.isOwn
                  ? 'linear-gradient(135deg, var(--purple), var(--purple-light))'
                  : 'rgba(255,255,255,0.06)',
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
            <div style={{
              padding: '10px 16px', borderRadius: '18px 18px 18px 4px',
              background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border)',
            }}>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                {[0, 0.2, 0.4].map((delay, idx) => (
                  <div key={idx} style={{
                    width: 6, height: 6, borderRadius: '50%', background: 'var(--text-muted)',
                    animation: `bounce 1s ease-in-out ${delay}s infinite`,
                  }} />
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
        display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0,
        position: 'relative',
      }}>
        {isRecording && (
          <div style={{
            position: 'absolute', bottom: 62, left: '50%', transform: 'translateX(-50%)',
            background: 'rgba(239,68,68,0.92)', color: '#fff',
            padding: '6px 16px', borderRadius: 20, fontSize: 12, fontWeight: 600,
            display: 'flex', alignItems: 'center', gap: 6, zIndex: 10, whiteSpace: 'nowrap',
          }}>
            <span style={{ animation: 'pulse 1s infinite' }}>●</span>
            Recording {recordingTime}s / 60s — Release to send
          </div>
        )}

        {status === 'connected' && (
          <button
            onMouseDown={startRecording}
            onMouseUp={stopRecording}
            onMouseLeave={() => { if (isRecording) stopRecording(); }}
            onTouchStart={(e) => { e.preventDefault(); startRecording(); }}
            onTouchEnd={(e) => { e.preventDefault(); stopRecording(); }}
            title={user?.isPremium ? 'Hold to record voice' : 'Premium only 👑'}
            style={{
              width: 42, height: 42, borderRadius: '50%', flexShrink: 0,
              background: isRecording ? 'rgba(239,68,68,0.35)' : user?.isPremium ? 'rgba(124,58,237,0.2)' : 'rgba(255,255,255,0.04)',
              border: isRecording ? '2px solid var(--red)' : '1px solid var(--border)',
              color: isRecording ? 'var(--red)' : user?.isPremium ? 'var(--purple-light)' : 'var(--text-muted)',
              cursor: 'pointer', fontSize: 18,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'all 0.15s',
              animation: isRecording ? 'pulse 1s infinite' : 'none',
              userSelect: 'none', WebkitUserSelect: 'none',
            }}
          >
            {isRecording ? '⏹' : '🎤'}
          </button>
        )}

        <input
          ref={inputRef}
          value={inputText}
          onChange={handleTyping}
          placeholder={status !== 'connected' ? 'Chat ended' : isRecording ? '🎤 Recording voice...' : 'Type a message...'}
          disabled={status !== 'connected' || isRecording}
          style={{ flex: 1, borderRadius: 12, height: 42, padding: '0 12px', opacity: status === 'connected' ? 1 : 0.5 }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) handleSendMessage(); }}
        />

        <button
          onClick={handleSendMessage}
          className="btn btn-primary"
          disabled={status !== 'connected' || !inputText.trim() || isRecording}
          style={{ borderRadius: 12, padding: '0 16px', height: 42, flexShrink: 0 }}
        >
          Send ➤
        </button>
      </div>

      {/* Dropdown Menu */}
      {menuOpen && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 90 }} onClick={() => setMenuOpen(false)} />
          <div style={{
            position: 'absolute', right: 12, top: 62,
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
        </>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}
          onClick={() => setReportOpen(false)}
        >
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
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}
