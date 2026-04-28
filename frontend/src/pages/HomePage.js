// HOME PAGE - JinnChat Style
// ================================
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import toast from 'react-hot-toast';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

export default function HomePage() {
  const { user, refreshUser } = useAuth();
  const [claimingReward, setClaimingReward] = useState(false);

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

  const features = [
    {
      icon: '💬',
      title: 'Anonymous Chat',
      desc: 'Chat with random strangers safely and anonymously',
    },
    {
      icon: '✨',
      title: 'Magical Stones',
      desc: 'Earn stones daily and spend them in the avatar shop',
    },
    {
      icon: '🛒',
      title: 'Avatar Shop',
      desc: 'Collect unique anime avatars and customize your profile',
    },
    {
      icon: '👑',
      title: 'Premium Otaku',
      desc: 'Unlock exclusive avatars and premium badge',
    },
  ];

  const quickLinks = [
    { to: '/chat',    icon: '💬', label: 'Start Chat',  desc: 'Chat with strangers' },
    { to: '/shop',    icon: '🛒', label: 'Avatar Shop', desc: 'Buy unique avatars' },
    { to: '/market',  icon: '💎', label: 'Market',      desc: 'Buy premium & stones' },
    { to: '/profile', icon: '👤', label: 'Profile',     desc: 'Manage your account' },
  ];

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: '0 16px 24px' }}>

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

      {/* ── Daily Reward (logged in only) ── */}
      {user && (
        <div className="card card-glow animate-fade" style={{
          marginBottom: 20,
          padding: '20px 18px',
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          flexWrap: 'wrap',
        }}>
          <span style={{ fontSize: 32, flexShrink: 0 }}>🎁</span>
          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{
              fontFamily: 'var(--font-display)',
              fontSize: 13,
              color: 'var(--purple-glow)',
              marginBottom: 4,
              letterSpacing: 0.5,
            }}>
              Daily Reward
            </div>
            <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>
              Claim your{' '}
              <strong style={{ color: 'var(--neon)' }}>+3 Magical Stones</strong> today!
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
            <div className="stones-display">
              <span>✨</span>
              <span style={{ fontFamily: 'var(--font-display)' }}>{user.magicalStones}</span>
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={claimDailyReward}
              disabled={!canClaimReward() || claimingReward}
            >
              {claimingReward
                ? <div className="spinner" style={{ width: 14, height: 14 }} />
                : '✨ Claim'}
            </button>
          </div>
          {!canClaimReward() && (
            <p style={{ width: '100%', color: 'var(--text-muted)', fontSize: 12, marginTop: 4 }}>
              ✅ Already claimed! Come back tomorrow.
            </p>
          )}
        </div>
      )}

      {/* ── Features (JinnChat horizontal cards) ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 24 }}>
        {features.map(({ icon, title, desc }) => (
          <div key={title} className="feat-card animate-fade">
            <div className="feat-icon">{icon}</div>
            <div>
              <div className="feat-title">{title}</div>
              <div className="feat-desc">{desc}</div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Quick Links 2×2 grid ── */}
      <div className="grid-2">
        {quickLinks.map(({ to, icon, label, desc }) => (
          <Link key={to} to={to} className="quick-card">
            <div className="quick-icon">{icon}</div>
            <div className="quick-label">{label}</div>
            <div className="quick-desc">{desc}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
