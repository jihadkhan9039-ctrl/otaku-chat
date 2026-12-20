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
      <nav className="top-nav">
        {/* Logo */}
        <Link to="/" className="nav-brand">
          <span style={{ fontSize: 21, filter: 'drop-shadow(0 0 10px rgba(56,189,248,0.55))' }}>⛩️</span>
          <span className="nav-brand-text">OTAKU CHAT</span>
        </Link>

        {/* Desktop nav links */}
        <div className="nav-links">
          {navLinks.map(({ path, label, icon }) => (
            <Link
              key={path}
              to={path}
              className={`nav-link ${isActive(path) ? 'active' : ''}`}
            >
              <span style={{ fontSize: 14 }}>{icon}</span> {label}
            </Link>
          ))}
        </div>

        {/* Right side */}
        <div className="nav-actions">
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
                  className={`nav-avatar-btn ${menuOpen ? 'active' : ''}`}
                  aria-label="Account menu"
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
                  <span className="nav-user-name">{user.name}</span>
                  {user.isPremium && (
                    <span className="badge badge-premium" style={{ fontSize: 10, padding: '2px 6px' }}>★</span>
                  )}
                </button>

                {/* Dropdown */}
                {menuOpen && (
                  <div className="nav-dropdown">
                    <Link
                      to="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="nav-dropdown-item"
                    >
                      👤 Profile
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="nav-dropdown-item nav-dropdown-logout"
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
          <div className="nav-backdrop" onClick={() => setMenuOpen(false)} />
        )}
      </nav>

      {/* ── Bottom Nav (Mobile only — JinnChat style) ── */}
      <nav className="mobile-nav">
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
          <Link to="/login" className={`nav-item ${isActive('/login') ? 'active' : ''}`}>
            <span className="nav-icon">🔑</span>
            <span className="nav-label">Login</span>
          </Link>
        )}
      </nav>
    </>
  );
}
