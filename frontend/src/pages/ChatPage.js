// ================================
// CHAT PAGE - SS এর সাথে exact match
// ================================
import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import axios from 'axios';
import { resolveMediaUrl } from '../utils/media';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';
const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// ── Default Avatar (letter-based, purple) ──────────────────
const DefaultAvatar = ({ name, size = 42 }) => (
  <div style={{
    width: size, height: size, minWidth: size,
    fontSize: size * 0.38, fontWeight: 'bold',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
    color: '#fff', borderRadius: '50%', flexShrink: 0,
    border: '2px solid rgba(125,211,252,0.5)',
  }}>
    {name?.[0]?.toUpperCase() || '?'}
  </div>
);

// ── Voice Message Player ────────────────────────────────────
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
      const mimeType = audioData.includes('audio/') ? audioData.split(';')[0].split(':')[1] : 'audio/webm';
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
      audio.onended = () => {
        setPlaying(false); setCurrentTime(0); clearInterval(intervalRef.current);
      };
    } catch (err) { console.error('Voice error:', err); }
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
  const fmt = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor(s || 0) % 60).padStart(2, '0')}`;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
      borderRadius: isOwn ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
      background: isOwn ? 'linear-gradient(135deg, #0284c7, #38bdf8)' : 'rgba(125, 211, 252, 0.10)',
      border: isOwn ? 'none' : '1px solid rgba(125, 211, 252, 0.16)',
      minWidth: 210, maxWidth: 280,
    }}>
      <button onClick={togglePlay} style={{
        width: 38, height: 38, borderRadius: '50%', flexShrink: 0, border: 'none',
        background: isOwn ? 'rgba(255,255,255,0.25)' : 'rgba(56,189,248,0.35)',
        color: '#fff', cursor: 'pointer', fontSize: 16,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {playing ? '⏸' : '▶'}
      </button>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ height: 5, borderRadius: 4, background: 'rgba(255,255,255,0.15)', overflow: 'hidden' }}>
          <div style={{
            height: '100%', borderRadius: 4,
            background: isOwn ? 'rgba(255,255,255,0.9)' : '#38bdf8',
            width: `${progress}%`, transition: 'width 0.1s linear',
          }} />
        </div>
        <div style={{ fontSize: 10, color: isOwn ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.4)', display: 'flex', justifyContent: 'space-between' }}>
          <span>🎤 Voice</span>
          <span>{fmt(totalDuration)}</span>
        </div>
      </div>
    </div>
  );
};

// ── Login Required Screen ───────────────────────────────────
const LoginRequired = ({ onGuest, guestLoading }) => (
  <div style={{
    height: '100dvh', display: 'flex', flexDirection: 'column',
    background: 'var(--bg-gradient)', alignItems: 'center', justifyContent: 'center',
    padding: 24, textAlign: 'center', gap: 14,
  }}>
    <div style={{ fontSize: 64 }}>🔐</div>
    <h2 style={{ color: '#38bdf8', fontSize: 22, margin: 0 }}>Login Required</h2>
    <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 14, maxWidth: 280, margin: 0 }}>
      Chat করতে হলে login করতে হবে।
    </p>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: 280, marginTop: 8 }}>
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
      <button
        onClick={onGuest}
        disabled={guestLoading}
        style={{
          width: '100%', padding: '13px 20px', borderRadius: 14,
          background: 'rgba(56,189,248,0.15)',
          border: '1px solid rgba(56,189,248,0.4)', color: '#38bdf8',
          fontSize: 14, fontWeight: 700, cursor: guestLoading ? 'not-allowed' : 'pointer',
          opacity: guestLoading ? 0.6 : 1,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
        }}>
        {guestLoading ? '...' : '👤 Continue as Guest'}
      </button>
    </div>
  </div>
);

// ══════════════════════════════════════════════════════════════
// MAIN CHAT PAGE
// ══════════════════════════════════════════════════════════════
export default function ChatPage() {
  const { user, token, login, refreshUser } = useAuth();
  const navigate = useNavigate();

  // ── All hooks first (Rules of Hooks) ──
  const [socket, setSocket]           = useState(null);
  const [status, setStatus]           = useState('idle');
  const [messages, setMessages]       = useState([]);
  const [inputText, setInputText]     = useState('');
  const [partnerInfo, setPartnerInfo] = useState(null);
  const [isTyping, setIsTyping]       = useState(false);
  const [onlineCount, setOnlineCount] = useState(0);
  const [reportOpen, setReportOpen]   = useState(false);
  const [reportReason, setReportReason] = useState('spam');
  const [menuOpen, setMenuOpen]       = useState(false);
  const [boostLoading, setBoostLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  // Word limit: 2500 chars per user session (server syncs real limit)
  const [wordLimit, setWordLimit] = useState({
    used: 0,
    limit: 2500,
    remaining: 2500,
  });

  const messagesEndRef   = useRef(null);
  const typingTimeoutRef = useRef(null);
  const inputRef         = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef   = useRef([]);
  const recordingTimerRef = useRef(null);
  const elapsedRef       = useRef(0);
  const recordingRef     = useRef(false);
  const streamRef        = useRef(null);
  const statusRef        = useRef(status);
  statusRef.current = status;

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Socket init
  useEffect(() => {
    if (!token) return;
    const s = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });

    s.on('online_count', (count) => setOnlineCount(count));

    s.on('searching', () => {
      setStatus('searching');
      setIsTyping(false);
      setMessages([]);
      setPartnerInfo(null);
      setWordLimit(prev => ({ ...prev, used: 0, remaining: prev.limit ?? 2500 }));
    });

    s.on('chat_connected', ({ partnerInfo }) => {
      setStatus('connected');
      setIsTyping(false);
      setPartnerInfo(partnerInfo);
      setWordLimit(prev => ({ ...prev, used: 0, remaining: prev.limit ?? 2500 }));
      setMessages([{
        id: 'sys_c', type: 'system',
        text: `You are now connected with ${partnerInfo?.name || 'Stranger'}! Say hi 👋`,
      }]);
    });

    s.on('receive_message', (msg) => {
      setMessages(prev => [...prev, { ...msg, isOwn: false }]);
      if (msg.wordCount !== undefined) {
        setWordLimit(prev => ({
          ...prev,
          used: msg.wordCount,
          remaining: prev.limit - msg.wordCount,
        }));
      }
    });

    s.on('message_sent', (msg) => {
      setMessages(prev => [...prev, { ...msg, isOwn: true }]);
      if (msg.wordCount !== undefined) {
        setWordLimit(prev => ({
          ...prev,
          used: msg.wordCount,
          remaining: prev.limit - msg.wordCount,
        }));
      }
    });

    s.on('receive_voice',         (v) => setMessages(prev => [...prev, { ...v, isOwn: false }]));
    s.on('voice_sent',            (v) => setMessages(prev => [...prev, { ...v, isOwn: true }]));
    s.on('voice_permission_denied', ({ message }) => toast.error(message, { icon: '👑' }));

    s.on('partner_left', () => {
      setStatus('disconnected');
      setIsTyping(false);
      setMessages(prev => [...prev, { id: 'sys_left', type: 'system', text: 'Stranger has left the chat.' }]);
    });

    s.on('partner_typing',   (t) => setIsTyping(!!t));
    s.on('chat_stopped',     ()  => { setStatus('idle'); setIsTyping(false); setMessages([]); setPartnerInfo(null); });

    // Word limit events from server
    s.on('word_limit_update', (d) => setWordLimit(prev => ({ ...prev, ...d })));
    s.on('word_limit_reached', (d) => {
      setWordLimit(prev => ({ ...prev, ...d }));
      toast.error(d.message || 'Word limit reached!', { duration: 5000 });
    });

    s.on('error_msg', (msg) => toast.error(msg));
    s.on('connect_error', (err) => {
      const msg = err?.message || '';
      if (/banned/i.test(msg)) {
        toast.error('তোমার account ban করা হয়েছে! Admin এর সাথে যোগাযোগ করো।');
      } else {
        toast.error(msg || 'Connection failed. Please try again.');
      }
    });

    setSocket(s);
    return () => s.disconnect();
  }, [token]);

  // Stop any ongoing recording if the chat session ends/changes
  useEffect(() => {
    if (status === 'connected') return;
    clearInterval(recordingTimerRef.current);
    recordingTimerRef.current = null;
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      mr.onstop = null;
      try { mr.stop(); } catch {}
    }
    mediaRecorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    recordingRef.current = false;
    elapsedRef.current = 0;
    if (isRecording) {
      setIsRecording(false);
      setRecordingTime(0);
    }
  }, [status, isRecording]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearInterval(recordingTimerRef.current);
      clearTimeout(typingTimeoutRef.current);
      const mr = mediaRecorderRef.current;
      if (mr && mr.state !== 'inactive') {
        mr.onstop = null;
        try { mr.stop(); } catch {}
      }
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
      recordingRef.current = false;
    };
  }, []);

  const handleGuestLogin = async () => {
    if (guestLoading) return;
    setGuestLoading(true);
    try {
      const res = await axios.post(`${API}/auth/guest`);
      login(res.data.token, res.data.user);
      toast.success('Joined as guest! 👻');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to join as guest');
    } finally {
      setGuestLoading(false);
    }
  };

  // ── Login guard (after all hooks) ──
  if (!token) {
    return <LoginRequired onGuest={handleGuestLogin} guestLoading={guestLoading} />;
  }

  // ── Helpers ─────────────────────────────────────────────
  const hasFiniteLimit = Number.isFinite(wordLimit.limit) && wordLimit.limit > 0;
  const limitPercent = hasFiniteLimit
    ? Math.min((wordLimit.used / wordLimit.limit) * 100, 100)
    : 0;
  const isPremiumUser = !!(user?.isPremium || wordLimit.isPremium);

  // Progress bar color: green → yellow → red
  const barColor = limitPercent < 60
    ? '#38bdf8'
    : limitPercent < 85
    ? '#fbbf24'
    : '#ef4444';

  // ── Voice recording ──────────────────────────────────────
  const startRecording = async () => {
    if (!user?.isPremium) { toast.error('Premium users only 👑'); return; }
    if (statusRef.current !== 'connected' || recordingRef.current) return;

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast.error('Microphone access denied!');
      return;
    }

    // Cancelled / disconnected while waiting for permission
    if (statusRef.current !== 'connected' || recordingRef.current) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }

    try {
      const mimeType =
        MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' :
        MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' :
        MediaRecorder.isTypeSupported('audio/ogg')  ? 'audio/ogg' : '';
      const mr = new MediaRecorder(stream, mimeType ? { mimeType } : {});
      streamRef.current = stream;
      mediaRecorderRef.current = mr;
      audioChunksRef.current = [];
      elapsedRef.current = 0;
      recordingRef.current = true;

      mr.ondataavailable = (e) => { if (e.data?.size > 0) audioChunksRef.current.push(e.data); };
      mr.onstop = () => {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
        const chunks = audioChunksRef.current;
        const duration = elapsedRef.current;
        audioChunksRef.current = [];
        if (chunks.length > 0 && socket?.connected) {
          const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = () => {
            if (socket?.connected && reader.result)
              socket.emit('send_voice', { audioData: reader.result, duration });
          };
          reader.readAsDataURL(blob);
        }
        stream.getTracks().forEach(t => t.stop());
        if (streamRef.current === stream) streamRef.current = null;
        mediaRecorderRef.current = null;
        recordingRef.current = false;
        elapsedRef.current = 0;
        setIsRecording(false);
        setRecordingTime(0);
      };

      mr.start(100);
      setIsRecording(true);
      setRecordingTime(0);
      recordingTimerRef.current = setInterval(() => {
        elapsedRef.current += 1;
        setRecordingTime(elapsedRef.current);
        if (elapsedRef.current >= 60) stopRecording();
      }, 1000);
    } catch {
      stream.getTracks().forEach(t => t.stop());
      streamRef.current = null;
      mediaRecorderRef.current = null;
      recordingRef.current = false;
      setIsRecording(false);
      setRecordingTime(0);
      toast.error('Failed to start recording');
    }
  };

  const stopRecording = () => {
    clearInterval(recordingTimerRef.current);
    recordingTimerRef.current = null;
    const mr = mediaRecorderRef.current;
    if (mr && recordingRef.current) {
      recordingRef.current = false;
      try {
        if (mr.state !== 'inactive') mr.stop();
      } catch {}
    }
    setIsRecording(false);
  };

  // ── Chat actions ────────────────────────────────────────
  const handleStartSearch  = () => socket?.emit('start_search');
  const handleNextStranger = () => socket?.emit('next_stranger');
  const handleStopChat     = () => socket?.emit('stop_chat');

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

  const handleBoostWordLimit = async () => {
    if (boostLoading) return;
    setBoostLoading(true);
    try {
      const res = await axios.post(
        `${API}/shop/boost-word-limit`, {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = res.data || {};
      setWordLimit(prev => {
        const limit = data.newLimit ?? prev.limit;
        const used = data.wordsUsed ?? prev.used;
        return {
          ...prev,
          used,
          limit,
          remaining: data.remaining ?? Math.max(0, limit - used),
          isPremium: false,
        };
      });
      toast.success(data.message || '+150 words added!');
      refreshUser();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to boost');
    } finally { setBoostLoading(false); }
  };

  const handleReport = async () => {
    if (!partnerInfo?.id) return;
    try {
      await axios.post(
        `${API}/reports`,
        { reportedUserId: partnerInfo.id, reason: reportReason, description: 'Reported during chat' },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success('Report submitted!');
      setReportOpen(false);
    } catch { toast.error('Failed to submit report'); }
  };

  const fmtTime = (ts) =>
    ts ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

  // ════════════════════════════════════════════════════════
  // IDLE SCREEN
  // ════════════════════════════════════════════════════════
  if (status === 'idle') {
    return (
      <div style={{
        height: '100dvh', display: 'flex', flexDirection: 'column',
        background: 'var(--bg-gradient)', alignItems: 'center', justifyContent: 'center', gap: 16,
      }}>
        <div style={{ fontSize: 64 }}>💬</div>
        <h2 style={{ color: '#38bdf8', margin: 0 }}>Random Chat</h2>
        {onlineCount > 0 && (
          <span style={{
            background: 'rgba(16,185,129,0.15)', color: '#10b981',
            border: '1px solid rgba(16,185,129,0.35)',
            padding: '4px 14px', borderRadius: 100, fontSize: 13,
          }}>● {onlineCount} online</span>
        )}
        <button
          onClick={handleStartSearch}
          style={{
            padding: '14px 36px', borderRadius: 14,
            background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
            border: 'none', color: '#fff', fontSize: 16, fontWeight: 700,
            cursor: 'pointer', boxShadow: '0 0 24px rgba(56,189,248,0.5)',
          }}>
          🔍 Start Chat
        </button>
      </div>
    );
  }

  // ════════════════════════════════════════════════════════
  // SEARCHING SCREEN
  // ════════════════════════════════════════════════════════
  if (status === 'searching') {
    return (
      <div style={{
        height: '100dvh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        background: 'var(--bg-gradient)', gap: 20,
      }}>
        {/* Spinner */}
        <div style={{
          width: 52, height: 52, borderRadius: '50%',
          border: '3px solid rgba(56,189,248,0.2)',
          borderTop: '3px solid #38bdf8',
          animation: 'spin 0.9s linear infinite',
        }} />
        <h3 style={{ color: '#fbbf24', margin: 0, fontSize: 18 }}>Searching for a stranger...</h3>
        <button
          onClick={handleStopChat}
          style={{
            padding: '10px 24px', borderRadius: 10,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
            color: 'rgba(255,255,255,0.6)', fontSize: 14,
            cursor: 'pointer',
          }}>
          ✕ Cancel
        </button>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ════════════════════════════════════════════════════════
  // CONNECTED / DISCONNECTED — Main Chat UI
  // ════════════════════════════════════════════════════════
  return (
    // ── Outer wrapper: full screen, no overflow ──
    <div style={{
      height: '100dvh',          /* dvh = dynamic viewport height — mobile browser bar বাদ দিয়ে */
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--bg-gradient)',
      overflow: 'hidden',        /* outer scroll বন্ধ */
      position: 'fixed',         /* mobile bounce scroll বন্ধ */
      inset: 0,                  /* top/right/bottom/left: 0 */
    }}>

      {/* ══ NAVBAR ══════════════════════════════════════════ */}
      {/* position: sticky + top:0 + zIndex → সবসময় উপরে দেখাবে */}
      <div style={{
        background: 'rgba(7, 20, 38, 0.86)',
        backdropFilter: 'blur(20px) saturate(140%)',
        WebkitBackdropFilter: 'blur(20px) saturate(140%)',
        borderBottom: '1px solid rgba(125, 211, 252, 0.16)',
        flexShrink: 0,
        position: 'sticky',
        top: 0,
        zIndex: 100,
      }}>

        {/* Top row: back + avatar + name/status + next + menu */}
        <div style={{
          padding: '10px 12px 6px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}>

          {/* Back arrow */}
          <button
            onClick={() => { handleStopChat(); navigate('/'); }}
            style={{
              background: 'none', border: 'none',
              color: '#38bdf8', fontSize: 22,
              cursor: 'pointer', flexShrink: 0,
              padding: '2px 6px',
              lineHeight: 1,
            }}>
            ←
          </button>

          {/* Avatar */}
          {partnerInfo?.avatarUrl
            ? <img
                src={resolveMediaUrl(partnerInfo.avatarUrl)} alt=""
                style={{
                  width: 44, height: 44, borderRadius: '50%',
                  objectFit: 'cover', flexShrink: 0,
                  border: '2px solid rgba(125,211,252,0.6)',
                }}
              />
            : <DefaultAvatar name={partnerInfo?.name || 'S'} size={44} />
          }

          {/* Name + status + PRO badge */}
          <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
            <div style={{
              fontWeight: 700,
              fontSize: 16,
              color: '#fff',
              lineHeight: 1.2,
              wordBreak: 'break-word',
              whiteSpace: 'normal',
            }}>
              {partnerInfo?.name || 'Stranger'}
            </div>

            <div style={{
              display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap',
            }}>
              <span style={{
                fontSize: 11,
                color: status === 'connected' ? '#10b981' : '#ef4444',
                display: 'flex', alignItems: 'center', gap: 4,
              }}>
                <span style={{
                  width: 7, height: 7, borderRadius: '50%',
                  background: status === 'connected' ? '#10b981' : '#ef4444',
                  display: 'inline-block',
                }} />
                {status === 'connected' ? 'Connected' : 'Disconnected'}
              </span>

              {partnerInfo?.isPremium && (
                <span style={{
                  background: 'linear-gradient(135deg, #f59e0b, #fbbf24)',
                  color: '#000', fontSize: 9, fontWeight: 800,
                  padding: '2px 6px', borderRadius: 10,
                  whiteSpace: 'nowrap', flexShrink: 0,
                  letterSpacing: 0.5,
                }}>★ PRO</span>
              )}
            </div>
          </div>

          {/* Next button */}
          <button
            onClick={status === 'connected' ? handleNextStranger : handleStartSearch}
            style={{
              padding: '8px 14px', borderRadius: 10, flexShrink: 0,
              background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
              border: 'none', color: '#fff',
              fontSize: 13, fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
              boxShadow: '0 0 16px rgba(56,189,248,0.4)',
              whiteSpace: 'nowrap',
            }}>
            ⏭ {status === 'connected' ? 'Next' : 'New'}
          </button>

          {/* Three-dot menu */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            style={{
              width: 36, height: 36, borderRadius: 9, cursor: 'pointer', flexShrink: 0,
              background: 'rgba(255,255,255,0.05)',
              color: '#fff', border: '1px solid rgba(255,255,255,0.1)',
              fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
            ⋮
          </button>
        </div>

        {/* ── Word Limit Progress Bar row ── */}
        {status === 'connected' && (
          isPremiumUser ? (
            <div style={{
              padding: '0 12px 10px 12px',
              display: 'flex', alignItems: 'center',
            }}>
              <span style={{ fontSize: 11, color: '#fbbf24', fontWeight: 600 }}>
                ♾️ Unlimited words (Premium)
              </span>
            </div>
          ) : (
          <div style={{
            padding: '0 12px 10px 12px',
            display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{
                height: 5, borderRadius: 4,
                background: 'rgba(255,255,255,0.1)',
                overflow: 'hidden',
              }}>
                <div style={{
                  height: '100%', borderRadius: 4,
                  background: barColor,
                  width: `${limitPercent}%`,
                  transition: 'width 0.3s ease, background 0.3s ease',
                  boxShadow: `0 0 6px ${barColor}80`,
                }} />
              </div>

              <div style={{
                fontSize: 10, color: 'rgba(255,255,255,0.4)',
                display: 'flex', justifyContent: 'flex-end',
              }}>
                {wordLimit.used}/{hasFiniteLimit ? wordLimit.limit : 2500}
              </div>
            </div>

            {!user?.isPremium && (
              <button
                onClick={handleBoostWordLimit}
                disabled={boostLoading}
                style={{
                  padding: '5px 12px', borderRadius: 20, flexShrink: 0,
                  background: boostLoading ? 'rgba(56,189,248,0.1)' : 'rgba(56,189,248,0.2)',
                  border: '1px solid rgba(56,189,248,0.5)',
                  color: '#38bdf8', fontSize: 12, fontWeight: 700,
                  cursor: boostLoading ? 'not-allowed' : 'pointer',
                  opacity: boostLoading ? 0.6 : 1,
                  whiteSpace: 'nowrap',
                  transition: 'all 0.2s',
                }}>
                {boostLoading ? '...' : '+150'}
              </button>
            )}
          </div>
          )
        )}
      </div>

      {/* ══ MESSAGES AREA ════════════════════════════════════ */}
      {/* flex:1 + overflowY:auto → বাকি জায়গা নিবে, scroll করবে */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '16px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        minHeight: 0,           /* flex child scroll এর জন্য জরুরি */
      }}>
        {messages.map((msg, i) => {
          if (msg.type === 'system') return (
            <div key={i} style={{ textAlign: 'center', padding: '4px 0' }}>
              <span style={{
                background: 'rgba(56,189,248,0.1)',
                color: 'rgba(255,255,255,0.45)',
                fontSize: 12, padding: '6px 18px',
                borderRadius: 100,
                border: '1px solid rgba(56,189,248,0.2)',
                display: 'inline-block',
              }}>{msg.text}</span>
            </div>
          );

          if (msg.type === 'voice') return (
            <div key={i} style={{ display: 'flex', justifyContent: msg.isOwn ? 'flex-end' : 'flex-start' }}>
              <VoiceMessage audioData={msg.audioData} duration={msg.duration} isOwn={msg.isOwn} />
            </div>
          );

          return (
            <div key={i} style={{
              display: 'flex',
              justifyContent: msg.isOwn ? 'flex-end' : 'flex-start',
              animation: 'fadeIn 0.2s ease',
            }}>
              <div style={{
                maxWidth: '75%', padding: '10px 14px',
                borderRadius: msg.isOwn ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                background: msg.isOwn
                  ? 'linear-gradient(135deg, #0284c7, #38bdf8)'
                  : 'rgba(125, 211, 252, 0.10)',
                color: '#fff', fontSize: 14, lineHeight: 1.5,
                wordBreak: 'break-word',
                border: msg.isOwn ? 'none' : '1px solid rgba(125, 211, 252, 0.16)',
                boxShadow: msg.isOwn ? '0 0 16px rgba(56,189,248,0.35)' : 'none',
              }}>
                {msg.text}
                <div style={{
                  fontSize: 10,
                  color: msg.isOwn ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.3)',
                  marginTop: 4,
                  textAlign: msg.isOwn ? 'right' : 'left',
                }}>
                  {fmtTime(msg.timestamp)}
                </div>
              </div>
            </div>
          );
        })}

        {/* Typing indicator */}
        {isTyping && status === 'connected' && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div style={{
              padding: '10px 16px',
              borderRadius: '18px 18px 18px 4px',
              background: 'rgba(125, 211, 252, 0.10)',
              border: '1px solid rgba(125, 211, 252, 0.16)',
            }}>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                {[0, 0.2, 0.4].map((delay, idx) => (
                  <div key={idx} style={{
                    width: 6, height: 6, borderRadius: '50%',
                    background: 'rgba(255,255,255,0.4)',
                    animation: `bounce 1s ease-in-out ${delay}s infinite`,
                  }} />
                ))}
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ══ INPUT BAR ════════════════════════════════════════ */}
      <div style={{
        padding: '10px 12px',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))', /* iPhone notch safe area */
        background: 'rgba(7, 20, 38, 0.9)',
        backdropFilter: 'blur(20px) saturate(140%)',
        WebkitBackdropFilter: 'blur(20px) saturate(140%)',
        borderTop: '1px solid rgba(125, 211, 252, 0.16)',
        display: 'flex', gap: 8, alignItems: 'center',
        flexShrink: 0, position: 'relative',
      }}>
        {/* Recording indicator */}
        {isRecording && (
          <div style={{
            position: 'absolute', bottom: 68, left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(239,68,68,0.9)', color: '#fff',
            padding: '6px 18px', borderRadius: 20,
            fontSize: 12, fontWeight: 600,
            display: 'flex', alignItems: 'center', gap: 6,
            zIndex: 10, whiteSpace: 'nowrap',
          }}>
            <span style={{ animation: 'pulse 1s infinite' }}>●</span>
            Recording {recordingTime}s / 60s
          </div>
        )}

        {/* Mic button */}
        {status === 'connected' && (
          <button
            onMouseDown={startRecording}
            onMouseUp={stopRecording}
            onMouseLeave={() => { if (isRecording) stopRecording(); }}
            onTouchStart={(e) => { e.preventDefault(); startRecording(); }}
            onTouchEnd={(e)   => { e.preventDefault(); stopRecording(); }}
            style={{
              width: 44, height: 44, borderRadius: '50%', flexShrink: 0,
              background: isRecording
                ? 'rgba(239,68,68,0.3)'
                : user?.isPremium
                  ? 'rgba(56,189,248,0.2)'
                  : 'rgba(255,255,255,0.04)',
              border: isRecording
                ? '2px solid #ef4444'
                : '1px solid rgba(255,255,255,0.1)',
              color: isRecording
                ? '#ef4444'
                : user?.isPremium ? '#38bdf8' : 'rgba(255,255,255,0.3)',
              cursor: 'pointer', fontSize: 20,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              userSelect: 'none', WebkitUserSelect: 'none',
            }}>
            {isRecording ? '⏹' : '🎤'}
          </button>
        )}

        {/* Text input */}
        <input
          ref={inputRef}
          value={inputText}
          onChange={handleTyping}
          placeholder={
            status !== 'connected' ? 'Chat ended'
            : isRecording ? '🎤 Recording...'
            : 'Type a message...'
          }
          disabled={status !== 'connected' || isRecording}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) handleSendMessage(); }}
          style={{
            flex: 1, height: 44, borderRadius: 12,
            padding: '0 14px', fontSize: 14,
            background: 'rgba(125, 211, 252, 0.07)',
            border: '1px solid rgba(125, 211, 252, 0.18)',
            color: '#fff', outline: 'none',
            opacity: status === 'connected' ? 1 : 0.5,
            transition: 'border-color 0.2s',
          }}
          onFocus={e => { e.target.style.borderColor = 'rgba(125,211,252,0.7)'; e.target.style.boxShadow = '0 0 0 3px rgba(56,189,248,0.18)'; }}
          onBlur={e  => { e.target.style.borderColor = 'rgba(125,211,252,0.18)'; e.target.style.boxShadow = 'none'; }}
        />

        {/* Send button */}
        <button
          onClick={handleSendMessage}
          disabled={status !== 'connected' || !inputText.trim() || isRecording}
          style={{
            height: 44, padding: '0 18px', borderRadius: 12, flexShrink: 0,
            background: status === 'connected' && inputText.trim() && !isRecording
              ? 'linear-gradient(135deg, #0284c7, #38bdf8)'
              : 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(56,189,248,0.3)',
            color: '#fff', fontSize: 14, fontWeight: 700,
            cursor: status === 'connected' && inputText.trim() ? 'pointer' : 'not-allowed',
            transition: 'all 0.2s',
            boxShadow: status === 'connected' && inputText.trim()
              ? '0 0 14px rgba(56,189,248,0.4)' : 'none',
          }}>
          Send ➤
        </button>
      </div>

      {/* ══ DROPDOWN MENU ════════════════════════════════════ */}
      {menuOpen && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 90 }}
            onClick={() => setMenuOpen(false)}
          />
          <div style={{
            position: 'absolute', right: 12, top: 64,
            background: 'rgba(8,22,42,0.98)',
            border: '1px solid rgba(56,189,248,0.4)',
            borderRadius: 12, minWidth: 160, padding: 6,
            boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
            zIndex: 200, backdropFilter: 'blur(20px)',
          }}>
            {partnerInfo?.id && !partnerInfo.isGuest && (
              <button
                onClick={() => { setReportOpen(true); setMenuOpen(false); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  width: '100%', padding: '9px 12px', borderRadius: 8,
                  background: 'none', border: 'none',
                  color: '#ef4444', fontSize: 13, fontWeight: 600,
                  cursor: 'pointer', textAlign: 'left',
                }}>
                🚩 Report
              </button>
            )}
            <button
              onClick={() => { handleStopChat(); setMenuOpen(false); }}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                width: '100%', padding: '9px 12px', borderRadius: 8,
                background: 'none', border: 'none',
                color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: 600,
                cursor: 'pointer', textAlign: 'left',
              }}>
              ■ Stop Chat
            </button>
          </div>
        </>
      )}

      {/* ══ REPORT MODAL ═════════════════════════════════════ */}
      {reportOpen && (
        <div
          style={{
            position: 'fixed', inset: 0,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1000, padding: 20,
          }}
          onClick={() => setReportOpen(false)}>
          <div
            style={{
              maxWidth: 380, width: '100%', padding: 28,
              background: '#0a1a30',
              border: '1px solid rgba(56,189,248,0.4)',
              borderRadius: 20,
              boxShadow: '0 0 40px rgba(56,189,248,0.2)',
            }}
            onClick={e => e.stopPropagation()}>
            <h3 style={{ marginBottom: 16, color: '#ef4444', fontSize: 16, margin: '0 0 16px' }}>
              🚩 Report Stranger
            </h3>
            <label style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12, display: 'block', marginBottom: 6 }}>
              Reason
            </label>
            <select
              value={reportReason}
              onChange={e => setReportReason(e.target.value)}
              style={{
                width: '100%', padding: '10px 12px', borderRadius: 10, marginBottom: 20,
                background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
                color: '#fff', fontSize: 14, outline: 'none',
              }}>
              <option value="spam">Spam</option>
              <option value="harassment">Harassment</option>
              <option value="inappropriate">Inappropriate Content</option>
              <option value="hate_speech">Hate Speech</option>
              <option value="other">Other</option>
            </select>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={handleReport}
                style={{
                  flex: 1, padding: '11px 0', borderRadius: 10, border: 'none',
                  background: '#ef4444', color: '#fff',
                  fontSize: 14, fontWeight: 700, cursor: 'pointer',
                }}>
                Submit
              </button>
              <button
                onClick={() => setReportOpen(false)}
                style={{
                  flex: 1, padding: '11px 0', borderRadius: 10,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: 'rgba(255,255,255,0.6)',
                  fontSize: 14, fontWeight: 600, cursor: 'pointer',
                }}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ GLOBAL KEYFRAMES ═════════════════════════════════ */}
      <style>{`
        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50%       { transform: translateY(-5px); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.3; }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }

        /* Scrollbar styling */
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(56,189,248,0.3); border-radius: 4px; }
      `}</style>
    </div>
  );
}
