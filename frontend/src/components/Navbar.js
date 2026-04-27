// ================================
// NAVBAR COMPONENT
// ================================
import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const DefaultAvatar = ({ name, size = 36 }) => (
  <div className="avatar-default" style={{ width: size, height: size, fontSize: size * 0.4 }}>
    {name?.[0]?.toUpperCase() || '?'}
  </div>
);

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (path) => location.pathname === path;

  const handleLogout = () => {
    logout();
    navigate('/');
    setMenuOpen(false);
  };

  const navLinks = [
    { path: '/', label: 'Home', icon: '⛩️' },
    { path: '/chat', label: 'Chat', icon: '💬' },
    { path: '/shop', label: 'Shop', icon: '🛒' },
    { path: '/market', label: 'Market', icon: '💎' },
  ];

  return (
    <nav style={{
      background: 'rgba(5, 5, 8, 0.95)',
      backdropFilter: 'blur(20px)',
      borderBottom: '1px solid rgba(124, 58, 237, 0.2)',
      padding: '0 24px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: '64px',
      position: 'sticky',
      top: 0,
      zIndex: 100,
    }}>
      {/* Logo */}
      <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 24 }}>⛩️</span>
        <span style={{
          fontFamily: 'var(--font-display)',
          fontSize: 18,
          fontWeight: 900,
          background: 'var(--gradient)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          letterSpacing: 1,
        }}>
          OTAKU CHAT
        </span>
      </Link>

      {/* Desktop Nav Links */}
      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }} className="desktop-nav">
        {navLinks.map(({ path, label, icon }) => (
          <Link key={path} to={path} style={{
            padding: '6px 16px',
            borderRadius: 8,
            textDecoration: 'none',
            fontWeight: 600,
            fontSize: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            color: isActive(path) ? 'var(--purple-glow)' : 'var(--text-dim)',
            background: isActive(path) ? 'rgba(124, 58, 237, 0.15)' : 'transparent',
            border: isActive(path) ? '1px solid var(--border-glow)' : '1px solid transparent',
            transition: 'all 0.2s',
          }}>
            <span>{icon}</span> {label}
          </Link>
        ))}
      </div>

      {/* Right Side */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {user ? (
          <>
            {/* Stones */}
            <div className="stones-display" style={{ fontSize: 13 }}>
              <span>✨</span>
              <span>{user.magicalStones || 0}</span>
            </div>

            {/* Profile */}
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '4px 8px',
                  borderRadius: 8,
                  color: 'var(--text)',
                }}
              >
                {user.customAvatarUrl || user.equippedAvatar?.imageUrl ? (
                  <img
                    src={user.customAvatarUrl || user.equippedAvatar?.imageUrl}
                    alt={user.name}
                    className={`avatar ${user.isPremium ? 'avatar-premium' : ''}`}
                    style={{ width: 36, height: 36 }}
                  />
                ) : (
                  <DefaultAvatar name={user.name} />
                )}
                <span style={{ fontSize: 14, fontWeight: 600, maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.name}
                </span>
                {user.isPremium && (
                  <span className="badge badge-premium" style={{ fontSize: 10, padding: '2px 6px' }}>★</span>
                )}
              </button>

              {/* Dropdown */}
              {menuOpen && (
                <div style={{
                  position: 'absolute',
                  right: 0,
                  top: '110%',
                  background: 'var(--card)',
                  border: '1px solid var(--border-glow)',
                  borderRadius: 12,
                  minWidth: 180,
                  padding: 8,
                  boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
                  zIndex: 200,
                }}>
                  <Link to="/profile" onClick={() => setMenuOpen(false)} style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '10px 12px', borderRadius: 8, textDecoration: 'none',
                    color: 'var(--text)', fontSize: 14, fontWeight: 600,
                  }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(124,58,237,0.1)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'none'}
                  >
                    👤 Profile
                  </Link>
                  <button onClick={handleLogout} style={{
                    display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                    padding: '10px 12px', borderRadius: 8, background: 'none',
                    border: 'none', color: 'var(--red)', fontSize: 14, fontWeight: 600,
                    cursor: 'pointer', textAlign: 'left',
                  }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.1)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'none'}
                  >
                    🚪 Logout
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <Link to="/login" className="btn btn-primary btn-sm">
            Login / Sign Up
          </Link>
        )}
      </div>

      {/* Close menu on outside click */}
      {menuOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 150 }} onClick={() => setMenuOpen(false)} />
      )}

      <style>{`
        @media (max-width: 768px) {
          .desktop-nav { display: none !important; }
        }
      `}</style>
    </nav>
  );
}
