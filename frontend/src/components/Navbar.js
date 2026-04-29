// ================================
// NAVBAR - JinnChat Style (Fixed)
// ================================
import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const DefaultAvatar = ({ name, size = 34 }) => (
  <div
    className="avatar-default"
    style={{ width: size, height: size, fontSize: size * 0.38 }}
  >
    {name?.[0]?.toUpperCase() || '?'}
  </div>
);

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (path) => location.pathname === path;
  const isChatPage = location.pathname === '/chat';

  const handleLogout = () => {
    logout();
    navigate('/');
    setMenuOpen(false);
  };

  const navLinks = [
    { path: '/',        label: 'Home',    icon: '⛩️' },
    { path: '/chat',    label: 'Chat',    icon: '💬' },
    { path: '/shop',    label: 'Shop',    icon: '🛒' },
    { path: '/market',  label: 'Market',  icon: '💎' },
  ];

  // চ্যাট পেজে থাকলে সিম্পল টপ বার দেখাবে (জিন্নচ্যাটের স্ক্রিনশটের মতো)
  if (isChatPage) {
    return (
      <nav style={{
        background: 'rgba(5, 5, 8, 0.95)',
        backdropFilter: 'blur(20px)',
        borderBottom: '1px solid rgba(124, 58, 237, 0.2)',
        padding: '0 15px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 58,
        position: 'sticky',
        top: 0,
        zIndex: 100,
      }}>
        <button 
          onClick={() => navigate('/')} 
          style={{ background: 'none', border: 'none', color: '#fff', fontSize: '20px', cursor: 'pointer' }}
        >
          ←
        </button>
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: 14 }}>
          {user ? `CHATTING AS ${user.name.toUpperCase()}` : 'ANONYMOUS CHAT'}
        </span>
        <div style={{ width: 24 }}></div> {/* Balance for flex */}
      </nav>
    );
  }

  return (
    <>
      {/* ── Top Navbar ── */}
      <nav style={{
        background: 'rgba(5, 5, 8, 0.95)',
        backdropFilter: 'blur(20px)',
        borderBottom: '1px solid rgba(124, 58, 237, 0.2)',
        padding: '0 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 58,
        position: 'sticky',
        top: 0,
        zIndex: 100,
      }}>

        {/* Logo */}
        <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 20 }}>⛩️</span>
          <span style={{
            fontFamily: 'var(--font-display)',
            fontSize: 15,
            fontWeight: 900,
            background: 'var(--gradient)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            letterSpacing: 1,
          }}>
            OTAKU CHAT
          </span>
        </Link>

        {/* Desktop nav links */}
        <div className="desktop-nav" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          {navLinks.map(({ path, label, icon }) => (
            <Link key={path} to={path} style={{
              padding: '5px 14px',
              borderRadius: 8,
              textDecoration: 'none',
              fontWeight: 600,
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              color: isActive(path) ? 'var(--purple-glow)' : 'var(--text-dim)',
              background: isActive(path) ? 'rgba(124,58,237,0.14)' : 'transparent',
              border: isActive(path) ? '1px solid var(--border-glow)' : '1px solid transparent',
              transition: 'all 0.2s',
            }}>
              <span style={{ fontSize: 14 }}>{icon}</span> {label}
            </Link>
          ))}
        </div>

        {/* Right side */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {user ? (
            <>
              <div className="stones-display" style={{ fontSize: 12 }}>
                <span>✨</span>
                <span>{user.magicalStones || 0}</span>
              </div>

              <div style={{ position: 'relative' }}>
                <button
                  onClick={() => setMenuOpen(!menuOpen)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '4px 6px',
                    borderRadius: 8,
                    color: 'var(--text)',
                  }}
                >
                  {user.customAvatarUrl || user.equippedAvatar?.imageUrl ? (
                    <img
                      src={user.customAvatarUrl || user.equippedAvatar?.imageUrl}
                      alt={user.name}
                      className={`avatar ${user.isPremium ? 'avatar-premium' : ''}`}
                      style={{ width: 34, height: 34, borderRadius: '50%' }}
                    />
                  ) : (
                    <DefaultAvatar name={user.name} />
                  )}
                  <span className="nav-name-mobile">{user.name}</span>
                </button>

                {menuOpen && (
                  <div className="dropdown-menu" style={{
                    position: 'absolute',
                    right: 0,
                    top: '110%',
                    background: 'rgba(13, 13, 24, 0.98)',
                    border: '1px solid var(--border-glow)',
                    borderRadius: 12,
                    minWidth: 170,
                    padding: 6,
                    zIndex: 200,
                    backdropFilter: 'blur(20px)',
                  }}>
                    <Link to="/profile" onClick={() => setMenuOpen(false)} className="dropdown-item">👤 Profile</Link>
                    <button onClick={handleLogout} className="dropdown-item logout">🚪 Logout</button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <Link to="/login" className="btn btn-primary btn-sm">Login / Sign Up</Link>
          )}
        </div>
      </nav>

      {/* নোট: মোবাইল বটম নেভবার এখন App.js থেকে নিয়ন্ত্রিত হচ্ছে, তাই এখান থেকে রিমুভ করা হয়েছে */}

      <style>{`
        @media (max-width: 768px) {
          .desktop-nav, .nav-name-mobile { display: none !important; }
        }
        .dropdown-item {
          display: flex; alignItems: center; gap: 8;
          padding: 9px 12px; borderRadius: 8;
          text-decoration: none; color: #fff;
          font-size: 13px; font-weight: 600; width: 100%;
          background: none; border: none; cursor: pointer;
        }
        .dropdown-item:hover { background: rgba(124,58,237,0.1); }
        .dropdown-item.logout { color: #ef4444; }
      `}</style>
    </>
  );
}
