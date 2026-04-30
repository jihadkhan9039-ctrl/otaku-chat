// ================================
// HOME PAGE - JinnChat Style
// ================================
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import toast from 'react-hot-toast';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

export default function HomePage() {
  const { user, refreshUser } = useAuth();
  const [claimingReward, setClaimingReward] = useState(false);
  const [stats, setStats] = useState({ totalUsers: 0, onlineUsers: 0 });

  const canClaimReward = () => {
    if (!user?.lastDailyReward) return true;
    const hours = (Date.now() - new Date(user.lastDailyReward)) / 3600000;
    return hours >= 24;
  };

  const claimDailyReward = async () => {
    setClaimingReward(true);
    try {
      const res = await axios.post(`${API}/auth/daily-reward`);
      toast.success(res.data.message + ' ✨');
      refreshUser();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Already claimed today!');
    } finally {
      setClaimingReward(false);
    }
  };

  // Stats load
  useEffect(() => {
    const loadStats = async () => {
      try {
        const res = await axios.get(`${API}/auth/stats`);
        setStats(res.data);
      } catch {}
    };
    loadStats();
  }, []);

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: '0 16px 24px', display: 'flex', flexDirection: 'column', minHeight: 'calc(100vh - 58px - 90px)' }}>

      {/* ── Hero ── */}
      <div className="hero-section animate-fade">
        <span className="hero-emoji">⛩️</span>
        <h1 className="hero-title">OTAKU CHAT</h1>
        <p className="hero-sub">匿名のランダムチャット</p>
        <p className="hero-desc">Anonymous random chat for anime lovers ✨</p>

        <div className="hero-buttons">
          <Link to="/chat" className="btn btn-primary btn-lg">
            💬 Start Chatting
          </Link>
          {!user && (
            <Link to="/login" className="btn btn-outline btn-lg">
              🎌 Join Now
            </Link>
          )}
        </div>
      </div>

      {/* ── Stats ── */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <div className="card" style={{ flex: 1, textAlign: 'center', padding: '14px 10px' }}>
          <div style={{ fontSize: 22, fontWeight: 900, fontFamily: 'var(--font-display)', color: 'var(--purple-glow)', marginBottom: 4 }}>
            {stats.totalUsers || '—'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>Total Users</div>
        </div>
        <div className="card" style={{ flex: 1, textAlign: 'center', padding: '14px 10px' }}>
          <div style={{ fontSize: 22, fontWeight: 900, fontFamily: 'var(--font-display)', color: 'var(--green)', marginBottom: 4 }}>
            {stats.onlineUsers || '—'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>● Online Now</div>
        </div>
      </div>

      {/* ── Daily Reward ── */}
      {user && (
        <div className="card card-glow animate-fade" style={{
          marginBottom: 20, padding: '16px 18px',
          display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap',
        }}>
          <span style={{ fontSize: 28, flexShrink: 0 }}>🎁</span>
          <div style={{ flex: 1, minWidth: 140 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 12, color: 'var(--purple-glow)', marginBottom: 3 }}>
              Daily Reward
            </div>
            <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>
              Claim your <strong style={{ color: 'var(--neon)' }}>+3 Magical Stones</strong> today!
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            <div className="stones-display">
              <span>✨</span>
              <span style={{ fontFamily: 'var(--font-display)' }}>{user.magicalStones}</span>
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={claimDailyReward}
              disabled={!canClaimReward() || claimingReward}
            >
              {claimingReward ? <div className="spinner" style={{ width: 14, height: 14 }} /> : '✨ Claim'}
            </button>
          </div>
          {!canClaimReward() && (
            <p style={{ width: '100%', color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>
              ✅ Already claimed! Come back tomorrow.
            </p>
          )}
        </div>
      )}

      {/* ── Community Links ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
        {/* Telegram */}
        <a
          href="https://t.me/+kFIPFuvZCzAxNDRl"
          target="_blank"
          rel="noopener noreferrer"
          style={{ textDecoration: 'none' }}
        >
          <div className="feat-card" style={{ borderColor: 'rgba(0,136,204,0.3)' }}>
            <div className="feat-icon" style={{ background: 'rgba(0,136,204,0.12)', borderColor: 'rgba(0,136,204,0.2)', fontSize: 24 }}>
              ✈️
            </div>
            <div>
              <div className="feat-title" style={{ color: '#29b6f6' }}>Join our Official Telegram Channel</div>
              <div className="feat-desc">Get updates, announcements and more</div>
            </div>
          </div>
        </a>

        {/* Facebook */}
        <a
          href="https://facebook.com/groups/1999425814295540/"
          target="_blank"
          rel="noopener noreferrer"
          style={{ textDecoration: 'none' }}
        >
          <div className="feat-card" style={{ borderColor: 'rgba(24,119,242,0.3)' }}>
            <div className="feat-icon" style={{ background: 'rgba(24,119,242,0.12)', borderColor: 'rgba(24,119,242,0.2)', fontSize: 24 }}>
              👥
            </div>
            <div>
              <div className="feat-title" style={{ color: '#1877f2' }}>Join Official Facebook Group</div>
              <div className="feat-desc" style={{ marginBottom: 2 }}>Meet with your partner here</div>
            </div>
          </div>
        </a>
      </div>

      {/* ── Footer ── */}
      <div style={{ textAlign: 'center', marginTop: 'auto', paddingTop: 16 }}>
        <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          Copyright © 2026 <span style={{ color: 'var(--purple-glow)' }}>Jihad's Creation</span>
        </p>
      </div>
    </div>
  );
}
