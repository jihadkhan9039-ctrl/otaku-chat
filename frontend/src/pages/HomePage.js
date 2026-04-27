// ================================
// HOME PAGE
// ================================
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import toast from 'react-hot-toast';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

export default function HomePage() {
  const { user, refreshUser } = useAuth();
  const [onlineCount, setOnlineCount] = useState(0);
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
    { icon: '💬', title: 'Anonymous Chat', desc: 'Chat with random strangers safely and anonymously' },
    { icon: '✨', title: 'Magical Stones', desc: 'Earn stones daily and spend them in the avatar shop' },
    { icon: '🛒', title: 'Avatar Shop', desc: 'Collect unique anime avatars and customize your profile' },
    { icon: '👑', title: 'Premium Otaku', desc: 'Unlock exclusive avatars and premium badge with premium membership' },
  ];

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '40px 24px' }}>
      {/* Hero */}
      <div style={{
        textAlign: 'center',
        padding: '60px 24px',
        position: 'relative',
        marginBottom: 60,
      }}>
        <div style={{
          position: 'absolute', inset: 0, zIndex: -1,
          background: 'radial-gradient(ellipse at center, rgba(124,58,237,0.15) 0%, transparent 70%)',
          borderRadius: 24,
        }} />
        
        <div style={{ fontSize: 64, marginBottom: 16 }}>⛩️</div>
        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(32px, 6vw, 64px)',
          fontWeight: 900,
          background: 'var(--gradient)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          letterSpacing: 3,
          marginBottom: 16,
          lineHeight: 1.2,
        }}>
          OTAKU CHAT
        </h1>
        <p style={{
          fontSize: 18,
          color: 'var(--text-dim)',
          maxWidth: 500,
          margin: '0 auto 32px',
          fontFamily: 'var(--font-jp)',
        }}>
          匿名のランダムチャット — Anonymous random chat for anime lovers ✨
        </p>

        <div style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/chat" className="btn btn-primary btn-lg">
            💬 Start Chatting
          </Link>
          {!user && (
            <Link to="/login" className="btn btn-outline btn-lg">
              🎌 Join Now
            </Link>
          )}
        </div>

        {onlineCount > 0 && (
          <div style={{ marginTop: 20 }}>
            <span className="badge badge-online">● {onlineCount} online</span>
          </div>
        )}
      </div>

      {/* Daily Reward for logged in users */}
      {user && (
        <div className="card card-glow" style={{ marginBottom: 40, textAlign: 'center', padding: 32 }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🎁</div>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 8, color: 'var(--purple-glow)' }}>
            Daily Reward
          </h3>
          <p style={{ color: 'var(--text-dim)', marginBottom: 20 }}>
            Claim your daily <strong style={{ color: 'var(--neon)' }}>+3 Magical Stones</strong> reward!
          </p>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20 }}>
            <div className="stones-display">
              <span>✨</span>
              <span style={{ fontFamily: 'var(--font-display)' }}>{user.magicalStones}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>stones</span>
            </div>
            <button
              className="btn btn-primary"
              onClick={claimDailyReward}
              disabled={!canClaimReward() || claimingReward}
            >
              {claimingReward ? <div className="spinner" style={{ width: 16, height: 16 }} /> : '✨ Claim Daily Reward'}
            </button>
          </div>
          {!canClaimReward() && (
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 12 }}>
              ✅ Already claimed today! Come back tomorrow.
            </p>
          )}
        </div>
      )}

      {/* Features */}
      <div className="grid-2" style={{ marginBottom: 60 }}>
        {features.map(({ icon, title, desc }) => (
          <div key={title} className="card" style={{
            background: 'var(--card)',
            borderColor: 'var(--border)',
            transition: 'all 0.3s',
            cursor: 'default',
          }}
            onMouseEnter={e => {
              e.currentTarget.style.borderColor = 'var(--border-glow)';
              e.currentTarget.style.transform = 'translateY(-4px)';
              e.currentTarget.style.boxShadow = '0 0 30px rgba(124,58,237,0.15)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.borderColor = 'var(--border)';
              e.currentTarget.style.transform = 'none';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <div style={{ fontSize: 36, marginBottom: 12 }}>{icon}</div>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 16, marginBottom: 8, color: 'var(--purple-glow)' }}>
              {title}
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: 14, lineHeight: 1.6 }}>{desc}</p>
          </div>
        ))}
      </div>

      {/* Quick Links */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: 16,
      }}>
        {[
          { to: '/chat', icon: '💬', label: 'Start Chat', desc: 'Chat with strangers' },
          { to: '/shop', icon: '🛒', label: 'Avatar Shop', desc: 'Buy unique avatars' },
          { to: '/market', icon: '💎', label: 'Market', desc: 'Buy premium & stones' },
          { to: '/profile', icon: '👤', label: 'Profile', desc: 'Manage your account' },
        ].map(({ to, icon, label, desc }) => (
          <Link key={to} to={to} style={{ textDecoration: 'none' }}>
            <div className="card" style={{
              textAlign: 'center',
              padding: 24,
              transition: 'all 0.3s',
            }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'rgba(124,58,237,0.1)';
                e.currentTarget.style.borderColor = 'var(--border-glow)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'var(--card)';
                e.currentTarget.style.borderColor = 'var(--border)';
              }}
            >
              <div style={{ fontSize: 32, marginBottom: 8 }}>{icon}</div>
              <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>{label}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{desc}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
