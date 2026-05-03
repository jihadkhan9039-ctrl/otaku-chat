// ================================
// CHAT PAGE - Pure Human Random Chat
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
const DefaultAvatar = ({ name, size = 42 }) => (
  <div style={{
    width: size, height: size, minWidth: size,
    fontSize: size * 0.38, fontWeight: 'bold',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'linear-gradient(135deg, var(--purple), var(--purple-light))',
    color: '#fff', borderRadius: '50%',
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
        color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
      }}>
        {playing ? '⏸' : '▶'}
      </button>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ height: 5, borderRadius: 4, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
          <div style={{ height: '100%', background: isOwn ? '#fff' : 'var(--purple-light)', width: `${progress}%` }} />
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>🎤 Voice Message</div>
      </div>
    </div>
  );
};

// ── Login Required ───────────────────────────────────────────
const LoginRequired = () => (
  <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', alignItems: 'center', justifyContent: 'center', padding: 28, textAlign: 'center', gap: 14 }}>
    <div style={{ fontSize: 64 }}>🔐</div>
    <h2 style={{ color: 'var(--purple-glow)', margin: 0 }}>Login Required</h2>
    <p style={{ color: 'var(--text-dim)', fontSize: 13, maxWidth: 260 }}>Chat করতে হলে login করতে হবে।</p>
    <Link to="/login" style={{ width: '100%', maxWidth: 280 }}><button className="btn btn-primary" style={{ width: '100%' }}>🚀 Login to Chat</button></Link>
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
  const typingTimeoutRef = useRef(null);
  const inputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!token) return;
    const s = io(SOCKET_URL, { auth: { token }, transports: ['websocket'] });

    s.on('online_count', (count) => setOnlineCount(count));
    s.on('searching', () => {
      setStatus('searching');
      setMessages([]);
      setPartnerInfo(null);
    });

    s.on('chat_connected', ({ partnerInfo }) => {
      setStatus('connected');
      setPartnerInfo(partnerInfo);
      setMessages([{ id: 'sys_c', type: 'system', text: `You are now connected with a stranger! Say hi 👋` }]);
    });

    s.on('receive_message', (msg) => setMessages(prev => [...prev, { ...msg, isOwn: false }]));
    s.on('message_sent', (msg) => setMessages(prev => [...prev, { ...msg, isOwn: true }]));
    s.on('receive_voice', (v) => setMessages(prev => [...prev, { ...v, isOwn: false }]));
    s.on('voice_sent', (v) => setMessages(prev => [...prev, { ...v, isOwn: true }]));
    s.on('partner_left', () => {
      setStatus('disconnected');
      setMessages(prev => [...prev, { id: 'sys_left', type: 'system', text: 'Stranger has left the chat.' }]);
    });
    s.on('partner_typing', (t) => setIsTyping(t));
    s.on('chat_stopped', () => { setStatus('idle'); setMessages([]); setPartnerInfo(null); });
    s.on('word_limit_update', (d) => setWordLimit(d));
    s.on('error_msg', (msg) => toast.error(msg));

    setSocket(s);
    return () => s.disconnect();
  }, [token]);

  if (!token) return <LoginRequired />;

  const startRecording = async () => {
    if (!user?.isPremium) { toast.error('Premium users only 👑'); return; }
    if (status !== 'connected' || isRecording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      elapsedRef.current = 0;
      mediaRecorder.ondataavailable = (e) => audioChunksRef.current.push(e.data);
      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => { if (socket && reader.result) socket.emit('send_voice', { audioData: reader.result, duration: elapsedRef.current }); };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(t => t.stop());
      };
      mediaRecorder.start();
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

  const handleStartSearch = () => socket?.emit('start_search');
  const handleNextStranger = () => socket?.emit('next_stranger');
  const handleStopChat = () => socket?.emit('stop_chat');
  const handleSendMessage = () => {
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
      typingTimeoutRef.current = setTimeout(() => socket.emit('typing', false), 1500);
    }
  };

  const wordProgress = wordLimit.limit > 0 ? Math.min((wordLimit.used / wordLimit.limit) * 100, 100) : 0;

  if (status === 'idle') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <div style={{ fontSize: 60 }}>💬</div>
        <h2 style={{ color: 'var(--purple-glow)' }}>Random Chat</h2>
        {onlineCount > 0 && <span className="badge badge-online">● {onlineCount} online</span>}
        <button className="btn btn-primary btn-lg" onClick={handleStartSearch}>🔍 Start Chat</button>
      </div>
    );
  }

  if (status === 'searching') {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--black)', gap: 18 }}>
        <div className="spinner" style={{ width: 50, height: 50 }} />
        <h3 style={{ color: '#fbbf24' }}>Searching for a stranger...</h3>
        <button className="btn btn-outline btn-sm" onClick={handleStopChat}>✕ Cancel</button>
      </div>
    );
  }

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--black)' }}>
      {/* Navbar */}
      <div style={{ padding: '10px 14px', background: 'var(--dark2)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
        <button onClick={() => { handleStopChat(); navigate('/'); }} style={{ background: 'none', border: 'none', color: '#fff', fontSize: 22 }}>←</button>
        <DefaultAvatar name={partnerInfo?.name || '?'} size={42} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{partnerInfo?.name || 'Stranger'}</div>
          <div style={{ fontSize: 10, color: status === 'connected' ? 'var(--green)' : 'var(--red)' }}>
            {status === 'connected' ? '● Connected' : '○ Offline'}
          </div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={handleNextStranger}>⏭ Next</button>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {messages.map((msg, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: msg.isOwn ? 'flex-end' : 'flex-start' }}>
            {msg.type === 'system' ? (
               <span style={{ fontSize: 12, color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)', padding: '4px 12px', borderRadius: 10 }}>{msg.text}</span>
            ) : msg.type === 'voice' ? (
              <VoiceMessage audioData={msg.audioData} duration={msg.duration} isOwn={msg.isOwn} />
            ) : (
              <div style={{
                maxWidth: '75%', padding: '10px 14px', borderRadius: 12,
                background: msg.isOwn ? 'var(--purple)' : 'rgba(255,255,255,0.06)',
                border: msg.isOwn ? 'none' : '1px solid var(--border)'
              }}>
                {msg.text}
              </div>
            )}
          </div>
        ))}
        {isTyping && <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Stranger is typing...</div>}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div style={{ padding: '10px 12px', background: 'var(--dark2)', display: 'flex', gap: 8, alignItems: 'center' }}>
        <button onMouseDown={startRecording} onMouseUp={stopRecording} style={{ background: isRecording ? 'red' : 'none', border: '1px solid var(--border)', borderRadius: '50%', width: 40, height: 40, color: '#fff' }}>🎤</button>
        <input
          value={inputText} onChange={handleTyping}
          placeholder="Type a message..."
          style={{ flex: 1, borderRadius: 10, padding: '0 12px', background: 'var(--dark3)', border: '1px solid var(--border)', color: '#fff', height: 40 }}
          onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
        />
        <button onClick={handleSendMessage} className="btn btn-primary">Send</button>
      </div>
    </div>
  );
}
