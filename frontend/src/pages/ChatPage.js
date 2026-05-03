// ================================
// CHAT PAGE - AI Bot + Shared Word Limit
// ================================
import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import axios from 'axios';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';
const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// ── Default Avatar ───────────────────────────────────────────
const DefaultAvatar = ({ name, size = 42, isBot = false }) => (
  <div style={{
    width: size, height: size, minWidth: size,
    fontSize: size * 0.38, fontWeight: 'bold',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: isBot
      ? 'linear-gradient(135deg, #ec4899, #f43f5e)'
      : 'linear-gradient(135deg, var(--purple), var(--purple-light))',
    color: '#fff', borderRadius: '50%',
  }}>
    {isBot ? '🌸' : name?.[0]?.toUpperCase() || '?'}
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
    audioRef.current.currentTime = ((e.clientX - rect.left) / rect.width) * totalDuration;
    setCurrentTime(audioRef.current.currentTime);
  };

  const formatTime = (sec) => {
    const s = Math.floor(sec || 0);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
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
        color: '#fff', cursor: 'pointer', fontSize: 14,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {playing ? '⏸' : '▶'}
      </button>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div onClick={handleSeek} style={{ height: 5, borderRadius: 4, cursor: 'pointer', background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
          <div style={{ height: '100%', borderRadius: 4, pointerEvents: 'none', background: isOwn ? 'rgba(255,255,255,0.9)' : 'var(--purple-light)', width: `${progress}%`, transition: 'width 0.1s linear' }} />
        </div>
        <div style={{ fontSize: 10, color: isOwn ? 'rgba(255,255,255,0.65)' : 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
          <span>🎤 Voice</span>
          <span>{playing ? formatTime(currentTime) : formatTime(totalDuration)}</span>
        </div>
      </div>
    </div>
  );
};

// ── Login Required ───────────────────────────────────────────
const LoginRequired = () => (
  <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', alignItems: 'center', justifyContent: 'center', padding: 28, textAlign: 'center', gap: 14 }}>
    <div style={{ fontSize: 64 }}>🔐</div>
    <h2 style={{ color: 'var(--purple-glow)', fontFamily: 'var(--font-display)', margin: 0 }}>Login Required</h2>
    <p style={{ color: 'var(--text-dim)', fontSize: 13, maxWidth: 260, margin: 0 }}>
      Chat করতে হলে login করতে হবে। Gmail বা Guest হিসেবে ঢুকতে পারবে।
    </p>
    <Link to="/login" style={{ textDecoration: 'none', width: '100%', maxWidth: 280 }}>
      <button className="btn btn-primary" style={{ width: '100%', padding: '13px', fontSize: 15 }}>
        🚀 Login to Chat
      </button>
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
  const [searchTimer, setSearchTimer] = useState(30); // AI countdown

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const inputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const elapsedRef = useRef(0);
  const searchCountdownRef = useRef(null);

  const isAIChat = partnerInfo?.isBot === true;

  useEffect(() => {
    document.body.style.paddingBottom = '0';
    return () => { document.body.style.paddingBottom = '90px'; };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!token) return;
    const s = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });

    s.on('online_count', (count) => setOnlineCount(count));
    s.on('searching', () => {
      setStatus('searching');
      setMessages([]);
      setPartnerInfo(null);
      setSearchTimer(15);
      // Countdown শুরু
      if (searchCountdownRef.current) clearInterval(searchCountdownRef.current);
      searchCountdownRef.current = setInterval(() => {
        setSearchTimer(prev => {
          if (prev <= 1) { clearInterval(searchCountdownRef.current); return 0; }
          return prev - 1;
        });
      }, 1000);
    });

    s.on('chat_connected', ({ partnerInfo }) => {
      if (searchCountdownRef.current) clearInterval(searchCountdownRef.current);
      setStatus('connected');
      setPartnerInfo(partnerInfo);
      setWordLimit({ used: 0, limit: 2500, remaining: 2500 });

      const isBot = partnerInfo?.isBot === true;
      setMessages([{
        id: 'sys_c', type: 'system',
        text: isBot
          ? `কোনো stranger পাওয়া যায়নি। Yuki 🌸 এর সাথে কথা বলো!`
          : `You are now connected with ${partnerInfo?.name || 'Stranger'}! Say hi 👋`,
      }]);
    });

    s.on('receive_message', (msg) => setMessages(prev => [...prev, { ...msg, isOwn: false }]));
    s.on('message_sent', (msg) => setMessages(prev => [...prev, { ...msg, isOwn: true }]));
    s.on('receive_voice', (v) => setMessages(prev => [...prev, { ...v, isOwn: false }]));
    s.on('voice_sent', (v) => setMessages(prev => [...prev, { ...v, isOwn: true }]));
    s.on('voice_permission_denied', ({ message }) => toast.error(message, { icon: '👑', duration: 4000 }));
    s.on('partner_left', () => {
      setStatus('disconnected');
      setMessages(prev => [...prev, { id: 'sys_left', type: 'system', text: 'Stranger has left the chat.' }]);
    });
    s.on('partner_typing', (t) => setIsTyping(t));
    s.on('chat_stopped', () => {
      if (searchCountdownRef.current) clearInterval(searchCountdownRef.current);
      setStatus('idle'); setMessages([]); setPartnerInfo(null);
    });
    s.on('word_limit_update', (d) => setWordLimit(d));
    s.on('word_limit_reached', (d) => { setWordLimit(d); toast.error(d.message, { duration: 5000 }); });
    s.on('error_msg', (msg) => toast.error(msg));

    setSocket(s);
    return () => {
      s.disconnect();
      if (searchCountdownRef.current) clearInterval(searchCountdownRef.current);
    };
  }, [token]);

  if (!token) return <LoginRequired />;

  // ── Voice Recording ──────────────────────────────────────
  const startRecording = async () => {
    if (!user?.isPremium) {
      toast.error('This feature is available for Premium users only 👑', { duration: 4000 });
      return;
    }
    if (status !== 'connected' || isRecording || isAIChat) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType =
        MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' :
        MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' :
        MediaRecorder.isTypeSupported('audio/ogg') ? 'audio/ogg' : '';
      const mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      elapsedRef.current = 0;
      mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data); };
      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (socket && reader.result) socket.emit('send_voice', { audioData: reader.result, duration: elapsedRef.current });
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(t => t.stop());
        setRecordingTime(0);
      };
      mediaRecorder.start(100);
      setIsRecording(true);
      recordingTimerRef.current = setInterval(() => {
        elapsedRef.current += 1;
        setRecordingTime(elapsedRef.current);
        if (elapsedRef.current >= 60) stopRecording();
      }, 1000);
    } catch { toast.error('Microphone access denied!'); }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      clearInterval(recordingTimerRef.current);
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  // ── Handlers ─────────────────────────────────────────────
  const handleStartSearch = () => socket?.emit('start_search');
  const handleNextStranger = () => socket?.emit('next_stranger');
  const handleStopChat = () => socket?.emit('stop_chat');
  const handleBack = () => { handleStopChat(); navigate('/'); };

  const handleBoostWordLimit = async () => {
    if (boostLoading) return;
    setBoostLoading(true);
    try {
      const res = await axios.post(`${API}/shop/boost-word-limit`, {}, { headers: { Authorization: `Bearer ${token}` } });
      setWordLimit(prev => ({ ...prev, limit: res.data.newLimit, remaining: res.data.newLimit - prev.used }));
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to boost');
    } finally { setBoostLoading(false); }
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
    if (status === 'connected' && !isAIChat) {
      socket.emit('typing', true);
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => socket.emit('typing', false), 1500);
    }
  };

  const handleReport = async () => {
    if (!partnerInfo?.id) return;
    try {
      await axios.post(`${API}/reports`, { reportedUserId: partnerInfo.id, reason: reportReason, description: 'Reported during chat' }, { headers: { Authorization: `Bearer ${token}` } });
      toast.success('Report submitted!');
      setReportOpen(false);
    } catch { toast.error('Failed to submit report'); }
  };

  const wordProgress = wordLimit.limit > 0 ? Math.min((wordLimit.used / wordLimit.limit) * 100, 100) : 0;
  const wordProgressColor = wordProgress > 85 ? '#ef4444' : wordProgress > 60 ? '#f59e0b' : '#a78bfa';

  // ── IDLE ─────────────────────────────────────────────────
  if (status === 'idle') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', alignItems: 'center', justifyContent: 'center', padding: 20, gap: 14 }}>
        <div style={{ fontSize: 60 }}>💬</div>
        <h2 style={{ color: 'var(--purple-glow)', fontFamily: 'var(--font-display)', margin: 0 }}>Random Chat</h2>
        <p style={{ color: 'var(--text-dim)', fontSize: 13, margin: 0 }}>Connect with a random stranger anonymously!</p>
        {onlineCount > 0 && <span className="badge badge-online">● {onlineCount} online</span>}
        <button className="btn btn-primary btn-lg" onClick={handleStartSearch}>🔍 Start Chat</button>
      </div>
    );
  }

  // ── SEARCHING ────────────────────────────────────────────
  if (status === 'searching') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)' }}>
        <div style={{ padding: '12px 16px', background: 'var(--dark2)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button onClick={handleBack} style={{ background: 'none', border: 'none', color: 'var(--purple-light)', fontSize: 20, cursor: 'pointer' }}>← Back</button>
          {onlineCount > 0 && <span className="badge badge-online">{onlineCount} online</span>}
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
          <div className="spinner" style={{ width: 50, height: 50 }} />
          <h3 style={{ color: '#fbbf24', margin: 0 }}>Searching for a stranger...</h3>
          {searchTimer > 0 && (
            <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: 0 }}>
              {searchTimer} সেকেন্ডে stranger না পেলে Yuki এর সাথে chat করো 🌸
            </p>
          )}
          <button className="btn btn-outline btn-sm" onClick={handleStopChat} style={{ color: 'var(--red)', borderColor: 'rgba(239,68,68,0.4)' }}>✕ Cancel</button>
        </div>
      </div>
    );
  }

  // ── CONNECTED / DISCONNECTED ─────────────────────────────
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', position: 'relative' }}>

      {/* ══ NAVBAR ══ */}
      <div style={{
        padding: '10px 14px', background: 'var(--dark2)',
        borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0,
      }}>
        <button onClick={handleBack} style={{ background: 'none', border: 'none', color: 'var(--purple-light)', fontSize: 22, cursor: 'pointer', flexShrink: 0 }}>←</button>

        <div style={{ flexShrink: 0 }}>
          {partnerInfo?.avatarUrl
            ? <img src={partnerInfo.avatarUrl} alt="" style={{ width: 42, height: 42, borderRadius: '50%', border: '2px solid var(--purple-glow)', objectFit: 'cover' }} />
            : <DefaultAvatar name={partnerInfo?.name || '?'} size={42} isBot={isAIChat} />
          }
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, overflow: 'hidden' }}>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {partnerInfo?.name || 'Stranger'}
            </span>
            {isAIChat && (
              <span style={{ background: 'linear-gradient(135deg, #ec4899, #f43f5e)', color: '#fff', fontSize: 9, fontWeight: 900, padding: '2px 6px', borderRadius: 4, flexShrink: 0 }}>AI</span>
            )}
            {!isAIChat && partnerInfo?.isPremium && (
              <span style={{ background: 'linear-gradient(135deg, #f59e0b, #fbbf24)', color: '#000', fontSize: 9, fontWeight: 900, padding: '2px 6px', borderRadius: 4, flexShrink: 0 }}>PRO</span>
            )}
          </div>

          <div style={{ fontSize: 10, color: isAIChat ? '#ec4899' : status === 'connected' ? 'var(--green)' : 'var(--red)', marginTop: 1 }}>
            {isAIChat ? '🌸 AI Assistant' : status === 'connected' ? '● Connected' : '○ Disconnected'}
          </div>

          {/* Word limit progress — normal user + connected + not AI */}
          {user && !user.isPremium && status === 'connected' && !isAIChat && (
            <div style={{ marginTop: 3, display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ flex: 1, height: 3, borderRadius: 3, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <div style={{ height: '100%', borderRadius: 3, background: wordProgressColor, width: `${wordProgress}%`, transition: 'width 0.3s ease' }} />
              </div>
              <span style={{ fontSize: 9, color: 'var(--text-muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                {wordLimit.used}/{wordLimit.limit}
              </span>
              <button onClick={handleBoostWordLimit} disabled={boostLoading} style={{
                background: 'rgba(124,58,237,0.2)', border: '1px solid rgba(124,58,237,0.35)',
                color: 'var(--purple-light)', fontSize: 8, fontWeight: 700,
                padding: '1px 5px', borderRadius: 4, cursor: 'pointer',
                opacity: boostLoading ? 0.5 : 1, flexShrink: 0, whiteSpace: 'nowrap',
              }}>🪨+150</button>
            </div>
          )}

          {user?.isPremium && status === 'connected' && !isAIChat && (
            <div style={{ fontSize: 9, color: '#fbbf24', marginTop: 3 }}>💎 Unlimited words</div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <button className="btn btn-primary btn-sm"
            onClick={status === 'connected' ? handleNextStranger : handleStartSearch}
            style={{ height: 36, padding: '0 12px', fontSize: 12 }}>
            {status === 'connected' ? '⏭ Next' : '🔍 New'}
          </button>
          {!isAIChat && (
            <button onClick={() => setMenuOpen(!menuOpen)} style={{
              width: 36, height: 36, borderRadius: 10, cursor: 'pointer',
              background: 'rgba(255,255,255,0.05)', color: 'var(--text)',
              border: '1px solid var(--border)', fontSize: 18,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>⋮</button>
          )}
        </div>
      </div>

      {/* ══ Messages ══ */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
        {messages.map((msg, i) => {
          if (msg.type === 'system') {
            return (
              <div key={msg.id || i} style={{ textAlign: 'center', padding: '6px 0' }}>
                <span style={{ background: 'rgba(124,58,237,0.08)', color: 'var(--text-muted)', fontSize: 12, padding: '5px 14px', borderRadius: 100, border: '1px solid var(--border)' }}>
                  {msg.text}
                </span>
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
            <div key={msg.id || i} style={{ display: 'flex', justifyContent: msg.isOwn ? 'flex-end' : 'flex-start', alignItems: 'flex-end', gap: 6 }}>
              {/* AI avatar */}
              {!msg.isOwn && isAIChat && (
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, #ec4899, #f43f5e)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, flexShrink: 0 }}>
                  🌸
                </div>
              )}
              <div style={{
                maxWidth: '75%', padding: '10px 14px', wordBreak: 'break-word',
                borderRadius: msg.isOwn ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                background: msg.isOwn
                  ? 'linear-gradient(135deg, var(--purple), var(--purple-light))'
                  : isAIChat
                    ? 'linear-gradient(135deg, rgba(236,72,153,0.15), rgba(244,63,94,0.1))'
                    : 'rgba(255,255,255,0.06)',
                color: 'var(--text)', fontSize: 14, lineHeight: 1.5,
                border: msg.isOwn ? 'none' : isAIChat ? '1px solid rgba(236,72,153,0.2)' : '1px solid var(--border)',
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
          <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'flex-end', gap: 6 }}>
            {isAIChat && (
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, #ec4899, #f43f5e)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, flexShrink: 0 }}>🌸</div>
            )}
            <div style={{ padding: '10px 16px', borderRadius: '18px 18px 18px 4px', background: isAIChat ? 'rgba(236,72,153,0.1)' : 'rgba(255,255,255,0.06)', border: `1px solid ${isAIChat ? 'rgba(236,72,153,0.2)' : 'var(--border)'}` }}>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                {[0, 0.2, 0.4].map((delay, idx) => (
                  <div key={idx} style={{ width: 6, height: 6, borderRadius: '50%', background: isAIChat ? '#ec4899' : 'var(--text-muted)', animation: `bounce 1s ease-in-out ${delay}s infinite` }} />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* ══ Input Bar ══ */}
      <div style={{ padding: '10px 12px', background: 'var(--dark2)', borderTop: '1px solid var(--border)', display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0, position: 'relative' }}>
        {isRecording && (
          <div style={{ position: 'absolute', bottom: 62, left: '50%', transform: 'translateX(-50%)', background: 'rgba(239,68,68,0.92)', color: '#fff', padding: '6px 16px', borderRadius: 20, fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6, zIndex: 10 }}>
            <span style={{ animation: 'pulse 1s infinite' }}>●</span>
            Recording {recordingTime}s / 60s — Release to send
          </div>
        )}

        {/* Mic — only for real chat, not AI */}
        {status === 'connected' && !isAIChat && (
          <button
            onMouseDown={startRecording} onMouseUp={stopRecording}
            onMouseLeave={() => { if (isRecording) stopRecording(); }}
            onTouchStart={(e) => { e.preventDefault(); startRecording(); }}
            onTouchEnd={(e) => { e.preventDefault(); stopRecording(); }}
            title={user?.isPremium ? 'Hold to record voice' : 'Premium only 👑'}
            style={{
              width: 42, height: 42, borderRadius: '50%', flexShrink: 0,
              background: isRecording ? 'rgba(239,68,68,0.35)' : user?.isPremium ? 'rgba(124,58,237,0.2)' : 'rgba(255,255,255,0.04)',
              border: isRecording ? '2px solid var(--red)' : '1px solid var(--border)',
              color: isRecording ? 'var(--red)' : user?.isPremium ? 'var(--purple-light)' : 'var(--text-muted)',
              cursor: 'pointer', fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center',
              userSelect: 'none', WebkitUserSelect: 'none',
              animation: isRecording ? 'pulse 1s infinite' : 'none',
            }}
          >
            {isRecording ? '⏹' : '🎤'}
          </button>
        )}

        <input
          ref={inputRef} value={inputText} onChange={handleTyping}
          placeholder={
            status !== 'connected' ? 'Chat ended'
            : isRecording ? '🎤 Recording...'
            : isAIChat ? 'Yuki কে কিছু বলো... 🌸'
            : 'Type a message...'
          }
          disabled={status !== 'connected' || isRecording}
          style={{ flex: 1, borderRadius: 12, height: 42, padding: '0 12px', opacity: status === 'connected' ? 1 : 0.5 }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) handleSendMessage(); }}
        />

        <button onClick={handleSendMessage} className="btn btn-primary"
          disabled={status !== 'connected' || !inputText.trim() || isRecording}
          style={{ borderRadius: 12, padding: '0 16px', height: 42, flexShrink: 0, background: isAIChat ? 'linear-gradient(135deg, #ec4899, #f43f5e)' : undefined }}>
          Send ➤
        </button>
      </div>

      {/* ══ Dropdown Menu ══ */}
      {menuOpen && !isAIChat && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 90 }} onClick={() => setMenuOpen(false)} />
          <div style={{ position: 'absolute', right: 12, top: 68, background: 'rgba(13,13,24,0.98)', border: '1px solid var(--border-glow)', borderRadius: 12, minWidth: 160, padding: 6, boxShadow: '0 8px 32px rgba(0,0,0,0.5)', zIndex: 200, backdropFilter: 'blur(20px)' }}>
            {partnerInfo?.id && !partnerInfo.isGuest && (
              <button onClick={() => { setReportOpen(true); setMenuOpen(false); }} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '9px 12px', borderRadius: 8, background: 'none', border: 'none', color: 'var(--red)', fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}>🚩 Report</button>
            )}
            <button onClick={() => { handleStopChat(); setMenuOpen(false); }} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '9px 12px', borderRadius: 8, background: 'none', border: 'none', color: 'var(--text-dim)', fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}>■ Stop Chat</button>
          </div>
        </>
      )}

      {/* ══ Report Modal ══ */}
      {reportOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }} onClick={() => setReportOpen(false)}>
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
        @keyframes bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
      `}</style>
    </div>
  );
}
