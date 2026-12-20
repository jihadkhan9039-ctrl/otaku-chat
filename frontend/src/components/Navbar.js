// ================================
// NAVBAR - JinnChat Style
// ================================
import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { resolveMediaUrl } from '../utils/media';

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

              {/* Avatar + dropdown */}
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
                      src={resolveMediaUrl(user.customAvatarUrl || user.equippedAvatar?.imageUrl)}
                      alt={user.name}
                      className={`avatar ${user.isPremium ? 'avatar-premium' : ''}`}
                      style={{ width: 34, height: 34 }}
                    />
                  ) : (
                    <DefaultAvatar name={user.name} />
                  )}
                  <span style={{
                    fontSize: 13,
                    fontWeight: 600,
                    maxWidth: 90,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}>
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
                    background: 'rgba(13, 13, 24, 0.98)',
                    border: '1px solid var(--border-glow)',
                    borderRadius: 12,
                    minWidth: 170,
                    padding: 6,
                    boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
                    zIndex: 200,
                    backdropFilter: 'blur(20px)',
                  }}>
                    <Link
                      to="/profile"
                      onClick={() => setMenuOpen(false)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: '9px 12px', borderRadius: 8,
                        textDecoration: 'none', color: 'var(--text)',
                        fontSize: 13, fontWeight: 600, transition: 'background 0.2s',
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(124,58,237,0.1)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'none'}
                    >
                      👤 Profile
                    </Link>
                    <button
                      onClick={handleLogout}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        width: '100%', padding: '9px 12px', borderRadius: 8,
                        background: 'none', border: 'none',
                        color: 'var(--red)', fontSize: 13, fontWeight: 600,
                        cursor: 'pointer', textAlign: 'left', transition: 'background 0.2s',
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

        {menuOpen && (
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 150 }}
            onClick={() => setMenuOpen(false)}
          />
        )}
      </nav>

      {/* ── Bottom Nav (Mobile only — JinnChat style, hidden on chat page) ── */}
      <nav className="mobile-nav" style={{ display: location.pathname === '/chat' ? 'none' : 'flex' }}>
        {navLinks.map(({ path, label, icon }) => (
          <Link
            key={path}
            to={path}
            className={`nav-item ${isActive(path) ? 'active' : ''}`}
          >
            <span className="nav-icon">{icon}</span>
            <span className="nav-label">{label}</span>
          </Link>
        ))}
        {user ? (
          <Link
            to="/profile"
            className={`nav-item ${isActive('/profile') ? 'active' : ''}`}
          >
            <span className="nav-icon">👤</span>
            <span className="nav-label">Profile</span>
          </Link>
        ) : (
          <Link to="/login" className="nav-item">
            <span className="nav-icon">🔑</span>
            <span className="nav-label">Login</span>
          </Link>
        )}
      </nav>

      <style>{`
        @media (min-width: 769px) {
          .mobile-nav { display: none !important; }
        }
        @media (max-width: 768px) {
          .desktop-nav { display: none !important; }
        }
      `}</style>
    </>
  );
}
