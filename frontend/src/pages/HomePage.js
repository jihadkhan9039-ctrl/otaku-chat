// ================================
// HOME PAGE - with Quiz Tab (Timer Fixed)
// ================================
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import toast from 'react-hot-toast';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// ── Countdown Timer ──────────────────────────────────────
function CountdownTimer({ targetTime, onEnd, style }) {
  const [timeLeft, setTimeLeft] = useState('');
  const onEndRef = useRef(onEnd);
  const firedRef = useRef(false);

  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    firedRef.current = false;
    if (!targetTime) {
      setTimeLeft('');
      return;
    }

    let timer;
    const calc = () => {
      const diff = new Date(targetTime) - new Date();
      if (diff <= 0) {
        setTimeLeft('00:00:00');
        clearInterval(timer);
        if (!firedRef.current) {
          firedRef.current = true;
          onEndRef.current?.();
        }
        return;
      }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setTimeLeft(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
    };

    calc();
    if (!firedRef.current) timer = setInterval(calc, 1000);
    return () => clearInterval(timer);
  }, [targetTime]);

  return <span style={style}>{timeLeft || '...'}</span>;
}

// ── Daily Quiz Component ─────────────────────────────────
function DailyQuiz({ token }) {
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState({});
  const [results, setResults] = useState({});
  const [submitting, setSubmitting] = useState({});

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/quiz/daily`, { headers: { Authorization: `Bearer ${token}` } });
      setQuizzes(res.data.quizzes || []);
    } catch (err) {
      if (err.response?.status === 403) toast.error(err.response.data.message);
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { loadQuizzes(); }, [loadQuizzes]);

  const submitAnswer = async (quizId) => {
    if (!answers[quizId]) return toast.error('একটা option select করো!');
    setSubmitting(prev => ({ ...prev, [quizId]: true }));
    try {
      const res = await axios.post(`${API}/quiz/daily/${quizId}/submit`,
        { answer: answers[quizId] },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setResults(prev => ({ ...prev, [quizId]: res.data }));
      if (res.data.isCorrect) toast.success(res.data.message);
      else toast.error(res.data.message);
      loadQuizzes();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    } finally { setSubmitting(prev => ({ ...prev, [quizId]: false })); }
  };

  if (loading) return <div style={{ textAlign: 'center', padding: 30 }}><div className="spinner" /></div>;

  if (quizzes.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
        <div style={{ fontSize: 40, marginBottom: 10 }}>📭</div>
        <p>আজকের কোনো quiz নেই।</p>
        <p style={{ fontSize: 12, marginTop: 6 }}>Admin কাল quiz দেবে!</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {quizzes.map((q, idx) => {
        const result = results[q._id];
        const isAnswered = q.isAnswered || result;
        return (
          <div key={q._id} className="card card-glow" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--purple-light)', fontWeight: 700 }}>Q{idx + 1}</span>
              <span style={{ fontSize: 11, color: 'var(--gold)' }}>+{q.stoneReward} ✨</span>
            </div>
            <p style={{ fontSize: 14, color: 'var(--text)', marginBottom: 14, lineHeight: 1.5 }}>{q.question}</p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {['A', 'B', 'C', 'D'].map(opt => {
                const isSelected = answers[q._id] === opt || q.userAnswer === opt;
                const isCorrect = (result?.correctAnswer || q.correctAnswer) === opt;
                const isWrong = isAnswered && isSelected && !isCorrect;

                let bg = 'rgba(255,255,255,0.04)';
                let border = '1px solid var(--border)';
                let color = 'var(--text)';

                if (isAnswered) {
                  if (isCorrect) { bg = 'rgba(16,185,129,0.15)'; border = '1px solid rgba(16,185,129,0.4)'; color = '#10b981'; }
                  else if (isWrong) { bg = 'rgba(239,68,68,0.12)'; border = '1px solid rgba(239,68,68,0.3)'; color = '#ef4444'; }
                } else if (isSelected) {
                  bg = 'rgba(124,58,237,0.2)'; border = '1px solid var(--purple-light)'; color = 'var(--purple-light)';
                }

                return (
                  <button key={opt} disabled={!!isAnswered}
                    onClick={() => !isAnswered && setAnswers(prev => ({ ...prev, [q._id]: opt }))}
                    style={{ background: bg, border, color, padding: '10px 14px', borderRadius: 10, textAlign: 'left', cursor: isAnswered ? 'default' : 'pointer', fontSize: 13, fontFamily: 'var(--font-body)', display: 'flex', alignItems: 'center', gap: 10, transition: 'all 0.2s' }}>
                    <span style={{ fontWeight: 700, fontSize: 12, opacity: 0.7 }}>{opt}.</span>
                    {q.options[opt]}
                    {isAnswered && isCorrect && <span style={{ marginLeft: 'auto' }}>✅</span>}
                    {isAnswered && isWrong && <span style={{ marginLeft: 'auto' }}>❌</span>}
                  </button>
                );
              })}
            </div>

            {!isAnswered ? (
              <button className="btn btn-primary btn-sm" onClick={() => submitAnswer(q._id)} disabled={!answers[q._id] || submitting[q._id]} style={{ marginTop: 12, width: '100%', justifyContent: 'center' }}>
                {submitting[q._id] ? '...' : '✅ Submit'}
              </button>
            ) : (
              <div style={{ marginTop: 10, fontSize: 12, color: (result?.isCorrect ?? q.isCorrect) ? '#10b981' : '#ef4444', textAlign: 'center' }}>
                {(result?.isCorrect ?? q.isCorrect)
                  ? `🎉 সঠিক! +${result?.stonesEarned ?? q.stonesEarned ?? 0} ✨`
                  : '😔 ভুল হয়েছে'}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Quiz Zone Component ──────────────────────────────────
function QuizZone({ token, user }) {
  const [zoneData, setZoneData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState('lobby');
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [startTime, setStartTime] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const loadZone = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await axios.get(`${API}/quiz/zone`, { headers: { Authorization: `Bearer ${token}` } });
      setZoneData(res.data);
    } catch (err) {
      if (err.response?.status === 403) toast.error(err.response.data.message);
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadZone(); }, [loadZone]);

  // Auto-refresh every 30 seconds to catch status changes
  useEffect(() => {
    const interval = setInterval(() => {
      if (phase === 'lobby') loadZone(false);
    }, 30000);
    return () => clearInterval(interval);
  }, [phase, loadZone]);

  const enterZone = async () => {
    if (!zoneData?.zoneId) return;
    try {
      const res = await axios.get(`${API}/quiz/zone/${zoneData.zoneId}/questions`, { headers: { Authorization: `Bearer ${token}` } });
      setQuestions(res.data.questions || []);
      setStartTime(Date.now());
      setPhase('playing');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load questions');
    }
  };

  const submitZone = async () => {
    if (submitting) return;
    if (Object.keys(answers).length === 0) {
      return toast.error('কমপক্ষে একটা প্রশ্নের উত্তর দাও!');
    }
    setSubmitting(true);
    const timeTaken = Math.max(0, Math.floor((Date.now() - (startTime || Date.now())) / 1000));
    try {
      const res = await axios.post(`${API}/quiz/zone/${zoneData.zoneId}/submit`,
        { answers, timeTaken },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setResult(res.data);
      setPhase('submitted');
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit');
      if (err.response?.status === 403) {
        // Already submitted / not eligible anymore → back to lobby
        setPhase('lobby');
        setAnswers({});
        loadZone(false);
      }
    } finally { setSubmitting(false); }
  };

  if (loading) return <div style={{ textAlign: 'center', padding: 30 }}><div className="spinner" /></div>;

  const hasLeaderboard = zoneData?.leaderboard?.length > 0;
  const rankEmojis = ['🥇', '🥈', '🥉'];

  // Inactive — no event
  if (!zoneData || zoneData.status === 'inactive') {
    return (
      <div style={{ textAlign: 'center', padding: 40 }}>
        <div style={{ fontSize: 50, marginBottom: 12 }}>🎯</div>
        <h3 style={{ color: 'var(--purple-glow)', marginBottom: 8 }}>Quiz Zone</h3>
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', borderRadius: 12, padding: '14px 20px', marginBottom: 20, display: 'inline-block' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, margin: 0 }}>
            📭 {zoneData?.message || 'No events now'}
          </p>
        </div>

        {hasLeaderboard && (
          <div className="card" style={{ padding: 16, textAlign: 'left' }}>
            <h4 style={{ color: 'var(--gold)', marginBottom: 12, fontSize: 14 }}>🏆 Last Event Leaderboard</h4>
            {zoneData.leaderboard.map((entry, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: i < zoneData.leaderboard.length - 1 ? '1px solid var(--border)' : 'none' }}>
                <span style={{ fontSize: 20 }}>{rankEmojis[i]}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{entry.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Score: {entry.score} | Time: {entry.timeTaken}s</div>
                </div>
                {i === 0 && <span style={{ fontSize: 11, color: 'var(--gold)', background: 'rgba(251,191,36,0.1)', padding: '2px 8px', borderRadius: 10 }}>🏆 Winner</span>}
              </div>
            ))}
            {zoneData.leaderboardExpiresAt && (
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10, textAlign: 'center' }}>
                Leaderboard expires: {new Date(zoneData.leaderboardExpiresAt).toLocaleDateString()}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  // Scheduled — countdown timer দেখাবে
  if (zoneData.status === 'scheduled') {
    return (
      <div style={{ textAlign: 'center', padding: 24 }}>
        <div style={{ fontSize: 50, marginBottom: 12 }}>⏰</div>
        <h3 style={{ color: 'var(--purple-glow)', marginBottom: 6 }}>{zoneData.title}</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 16 }}>Quiz Zone শুরু হবে:</p>

        {/* Big countdown timer */}
        <div style={{
          background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(124,58,237,0.3)',
          borderRadius: 16, padding: '16px 24px', marginBottom: 16, display: 'inline-block',
        }}>
          <CountdownTimer
            targetTime={zoneData.startTime}
            onEnd={loadZone}
            style={{ fontSize: 36, fontFamily: 'var(--font-display)', fontWeight: 900, color: 'var(--neon)', letterSpacing: 2 }}
          />
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginBottom: 16 }}>
          <div style={{ textAlign: 'center', background: 'rgba(255,255,255,0.04)', borderRadius: 10, padding: '8px 16px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>শুরু হবে</div>
            <div style={{ fontSize: 12, color: 'var(--text)' }}>{new Date(zoneData.startTime).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })}</div>
          </div>
          <div style={{ textAlign: 'center', background: 'rgba(255,255,255,0.04)', borderRadius: 10, padding: '8px 16px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>সময়কাল</div>
            <div style={{ fontSize: 12, color: 'var(--text)' }}>৩০ মিনিট</div>
          </div>
        </div>

        <div style={{ background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: 12, padding: '10px 16px' }}>
          <p style={{ color: '#fbbf24', fontSize: 13, fontWeight: 700, margin: 0 }}>🏆 Prize: {zoneData.prize}</p>
        </div>
      </div>
    );
  }

  // Active + ended — lobby
  if ((zoneData.status === 'active' || zoneData.status === 'ended') && phase === 'lobby') {
    const isEnded = zoneData.status === 'ended';
    return (
      <div style={{ textAlign: 'center', padding: 24 }}>
        <div style={{ fontSize: 50, marginBottom: 10 }}>🎯</div>
        <h3 style={{ color: 'var(--purple-glow)', marginBottom: 6 }}>{zoneData.title}</h3>
        {zoneData.description && <p style={{ color: 'var(--text-dim)', fontSize: 13, marginBottom: 12 }}>{zoneData.description}</p>}

        <div style={{ background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: 12, padding: '12px 16px', marginBottom: 16 }}>
          <p style={{ color: '#fbbf24', fontSize: 13, fontWeight: 700, margin: 0 }}>🏆 Prize: {zoneData.prize}</p>
        </div>

        {!isEnded && zoneData.endTime && (
          <div style={{ marginBottom: 16 }}>
            <p style={{ fontSize: 12, color: '#ef4444', marginBottom: 6 }}>⏰ শেষ হবে:</p>
            <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 12, padding: '10px 20px', display: 'inline-block' }}>
              <CountdownTimer
                targetTime={zoneData.endTime}
                onEnd={loadZone}
                style={{ fontSize: 28, fontFamily: 'var(--font-display)', fontWeight: 900, color: '#ef4444', letterSpacing: 2 }}
              />
            </div>
          </div>
        )}

        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>👥 Participants: {zoneData.totalParticipants}</p>

        {!isEnded ? (
          <button className="btn btn-primary btn-lg" onClick={enterZone} style={{ width: '100%', justifyContent: 'center' }}>
            🚀 Start Quiz
          </button>
        ) : (
          <div>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 12 }}>Event শেষ হয়েছে।</p>
            {hasLeaderboard && (
              <div className="card" style={{ padding: 16, textAlign: 'left' }}>
                <h4 style={{ color: 'var(--gold)', marginBottom: 12, fontSize: 14 }}>🏆 Leaderboard</h4>
                {zoneData.leaderboard.map((entry, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: i < zoneData.leaderboard.length - 1 ? '1px solid var(--border)' : 'none' }}>
                    <span style={{ fontSize: 20 }}>{rankEmojis[i]}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{entry.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Score: {entry.score} | Time: {entry.timeTaken}s</div>
                    </div>
                    {i === 0 && <span style={{ fontSize: 11, color: 'var(--gold)', background: 'rgba(251,191,36,0.1)', padding: '2px 8px', borderRadius: 10 }}>🏆 Winner</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Playing
  if (phase === 'playing') {
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 10, padding: '8px 14px' }}>
          <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>⏰ Zone ends in:</span>
          <CountdownTimer
            targetTime={zoneData.endTime}
            onEnd={() => { if (Object.keys(answers).length > 0) submitZone(); }}
            style={{ fontSize: 16, fontWeight: 700, color: '#ef4444', fontFamily: 'var(--font-display)' }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {questions.map((q, idx) => (
            <div key={q._id} className="card" style={{ padding: 14 }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--purple-light)', marginBottom: 8 }}>Q{idx + 1}</p>
              <p style={{ fontSize: 14, color: 'var(--text)', marginBottom: 12, lineHeight: 1.5 }}>{q.question}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {['A', 'B', 'C', 'D'].map(opt => (
                  <button key={opt} onClick={() => setAnswers(prev => ({ ...prev, [q._id]: opt }))} style={{
                    background: answers[q._id] === opt ? 'rgba(124,58,237,0.25)' : 'rgba(255,255,255,0.04)',
                    border: answers[q._id] === opt ? '1px solid var(--purple-light)' : '1px solid var(--border)',
                    color: answers[q._id] === opt ? 'var(--purple-light)' : 'var(--text)',
                    padding: '9px 12px', borderRadius: 8, textAlign: 'left', cursor: 'pointer',
                    fontSize: 13, fontFamily: 'var(--font-body)', display: 'flex', alignItems: 'center', gap: 8, transition: 'all 0.15s',
                  }}>
                    <span style={{ fontWeight: 700, fontSize: 11, opacity: 0.7 }}>{opt}.</span>
                    {q.options[opt]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <button className="btn btn-primary" onClick={submitZone} disabled={submitting} style={{ width: '100%', justifyContent: 'center', marginTop: 16 }}>
          {submitting ? '...' : '✅ Submit All Answers'}
        </button>
      </div>
    );
  }

  // Submitted
  if (phase === 'submitted') {
    return (
      <div style={{ textAlign: 'center', padding: 30 }}>
        <div style={{ fontSize: 60, marginBottom: 12 }}>🎉</div>
        <h3 style={{ color: 'var(--purple-glow)', marginBottom: 8 }}>জমা দেওয়া হয়েছে!</h3>
        <div style={{ background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(124,58,237,0.3)', borderRadius: 12, padding: 16, marginBottom: 16 }}>
          <p style={{ fontSize: 28, fontWeight: 900, color: 'var(--purple-glow)', margin: 0 }}>{result?.score}/{result?.total}</p>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>সঠিক উত্তর</p>
        </div>
        <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>Result আসতে একটু সময় লাগবে।</p>
        <button className="btn btn-outline btn-sm" onClick={() => { setPhase('lobby'); loadZone(); }} style={{ marginTop: 12 }}>🏆 Leaderboard দেখো</button>
      </div>
    );
  }

  return null;
}

// ── Quiz Sub-Tabs ────────────────────────────────────────
function QuizTabs({ token, user }) {
  const [quizTab, setQuizTab] = useState('daily');
  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button onClick={() => setQuizTab('daily')} className={quizTab === 'daily' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}>📅 Daily Quiz</button>
        <button onClick={() => setQuizTab('zone')} className={quizTab === 'zone' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}>🎯 Quiz Zone</button>
      </div>
      {quizTab === 'daily' && <DailyQuiz token={token} />}
      {quizTab === 'zone' && <QuizZone token={token} user={user} />}
    </div>
  );
}

// ── Main HomePage ────────────────────────────────────────
export default function HomePage() {
  const { user, token, refreshUser } = useAuth();
  const [claimingReward, setClaimingReward] = useState(false);
  const [stats, setStats] = useState({ totalUsers: 0, onlineUsers: 0, totalChats: 0 });
  const [activeTab, setActiveTab] = useState('home');

  const canClaimReward = () => {
    if (!user?.lastDailyReward) return true;
    return (Date.now() - new Date(user.lastDailyReward)) / 3600000 >= 24;
  };

  const claimDailyReward = async () => {
    setClaimingReward(true);
    try {
      const res = await axios.post(`${API}/auth/daily-reward`, {}, { headers: { Authorization: `Bearer ${token}` } });
      toast.success(res.data.message + ' ✨');
      refreshUser();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Already claimed today!');
    } finally { setClaimingReward(false); }
  };

  useEffect(() => {
    axios.get(`${API}/auth/stats`).then(r => setStats(r.data)).catch(() => {});
  }, []);

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: '0 16px 24px', display: 'flex', flexDirection: 'column', minHeight: 'calc(100vh - 58px - 90px)' }}>

      {/* ── Tab Bar ── */}
      <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--border)', marginBottom: 16, marginTop: 4 }}>
        {[{ id: 'home', label: '🏠 Home' }, { id: 'quiz', label: '🎯 Quiz' }].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
            flex: 1, padding: '10px 0', background: 'none', border: 'none',
            borderBottom: activeTab === tab.id ? '2px solid var(--purple-light)' : '2px solid transparent',
            color: activeTab === tab.id ? 'var(--purple-light)' : 'var(--text-muted)',
            fontWeight: activeTab === tab.id ? 700 : 400, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-body)',
          }}>{tab.label}</button>
        ))}
      </div>

      {/* ── HOME TAB ── */}
      {activeTab === 'home' && (
        <>
          <div className="hero-section animate-fade">
            <span className="hero-emoji">⛩️</span>
            <h1 className="hero-title">OTAKU CHAT</h1>
            <p className="hero-sub">匿名のランダムチャット</p>
            <p className="hero-desc">Anonymous random chat for anime lovers ✨</p>
            <div className="hero-buttons">
              <Link to="/chat" className="btn btn-primary btn-lg">💬 Start Chatting</Link>
              {!user && <Link to="/login" className="btn btn-outline btn-lg">🎌 Join Now</Link>}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
            {[
              { value: stats.totalUsers || '0', label: '👥 Users', color: 'var(--purple-glow)' },
              { value: stats.onlineUsers || '0', label: '● Online', color: 'var(--green)' },
              { value: stats.totalChats || '0', label: '💬 Chats', color: 'var(--neon-cyan)' },
            ].map(s => (
              <div key={s.label} className="card" style={{ flex: 1, textAlign: 'center', padding: '12px 8px' }}>
                <div style={{ fontSize: 20, fontWeight: 900, fontFamily: 'var(--font-display)', color: s.color, marginBottom: 3 }}>{s.value}</div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{s.label}</div>
              </div>
            ))}
          </div>

          {user && (
            <div className="card card-glow animate-fade" style={{ marginBottom: 20, padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 28, flexShrink: 0 }}>🎁</span>
              <div style={{ flex: 1, minWidth: 140 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 12, color: 'var(--purple-glow)', marginBottom: 3 }}>Daily Reward</div>
                <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>Claim your <strong style={{ color: 'var(--neon)' }}>+3 Magical Stones</strong> today!</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                <div className="stones-display"><span>✨</span><span style={{ fontFamily: 'var(--font-display)' }}>{user.magicalStones}</span></div>
                <button className="btn btn-primary btn-sm" onClick={claimDailyReward} disabled={!canClaimReward() || claimingReward}>
                  {claimingReward ? <div className="spinner" style={{ width: 14, height: 14 }} /> : '✨ Claim'}
                </button>
              </div>
              {!canClaimReward() && <p style={{ width: '100%', color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>✅ Already claimed! Come back tomorrow.</p>}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
            <a href="https://t.me/+kFIPFuvZCzAxNDRl" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
              <div className="feat-card" style={{ borderColor: 'rgba(0,136,204,0.3)' }}>
                <div className="feat-icon" style={{ background: 'rgba(0,136,204,0.12)', borderColor: 'rgba(0,136,204,0.2)', fontSize: 24 }}>✈️</div>
                <div><div className="feat-title" style={{ color: '#29b6f6' }}>Join our Official Telegram Channel</div><div className="feat-desc">Get updates, announcements and more</div></div>
              </div>
            </a>
            <a href="https://facebook.com/groups/1999425814295540/" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
              <div className="feat-card" style={{ borderColor: 'rgba(24,119,242,0.3)' }}>
                <div className="feat-icon" style={{ background: 'rgba(24,119,242,0.12)', borderColor: 'rgba(24,119,242,0.2)', fontSize: 24 }}>👥</div>
                <div><div className="feat-title" style={{ color: '#1877f2' }}>Join Official Facebook Group</div><div className="feat-desc">Meet with your partner here</div></div>
              </div>
            </a>
          </div>

          <div style={{ textAlign: 'center', marginTop: 'auto', paddingTop: 16 }}>
            <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Copyright © 2026 <span style={{ color: 'var(--purple-glow)' }}>Jihad's Creation</span></p>
          </div>
        </>
      )}

      {/* ── QUIZ TAB ── */}
      {activeTab === 'quiz' && (
        <div>
          {!user && (
            <div style={{ textAlign: 'center', padding: 40 }}>
              <div style={{ fontSize: 50, marginBottom: 12 }}>🔐</div>
              <h3 style={{ color: 'var(--purple-glow)', marginBottom: 8 }}>Login Required</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 16 }}>Quiz করতে Gmail দিয়ে login করো!</p>
              <Link to="/login"><button className="btn btn-primary">🚀 Login Now</button></Link>
            </div>
          )}

          {user?.isGuest && (
            <div style={{ textAlign: 'center', padding: 40 }}>
              <div style={{ fontSize: 50, marginBottom: 12 }}>🎌</div>
              <h3 style={{ color: 'var(--purple-glow)', marginBottom: 8 }}>Gmail Login দরকার</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 16 }}>Quiz Zone শুধু Gmail দিয়ে login করা user দের জন্য!</p>
              <Link to="/login"><button className="btn btn-primary">Gmail দিয়ে Login করো</button></Link>
            </div>
          )}

          {user && !user.isGuest && <QuizTabs token={token} user={user} />}
        </div>
      )}
    </div>
  );
}
