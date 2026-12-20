// ================================
// LOGIN PAGE - Deep Link for Median App
// ================================
import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

import { API_URL, BACKEND_URL } from '../config';

const API = API_URL;

// ── Median/WebView detect ────────────────────────────────
const isWebView = () => {
  const ua = navigator.userAgent || '';
  return (
    ua.includes('median') ||
    ua.includes('Median') ||
    ua.includes('gonative') ||
    (ua.includes('wv') && ua.includes('Android'))
  );
};

// URL parameter may be decoded already, or encoded once/twice.
const parseUserParam = (raw) => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {}
  try {
    return JSON.parse(decodeURIComponent(raw));
  } catch {}
  return null;
};

const ERROR_MESSAGES = {
  banned: 'তোমার account ban করা হয়েছে। Admin এর সাথে যোগাযোগ করো।',
  google_failed: 'Google login failed. Please try again.',
  invalid_state: 'Login session expired. Please try again.',
  no_email: 'Google account থেকে email পাওয়া যায়নি।',
  server_error: 'Server error during login. Please try again.',
  cancelled: 'Google login cancelled.',
};

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);

  // ── Deep link callback — app এ ফিরে আসার পর token catch ──
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get('token');
    const userData = params.get('user');
    const error = params.get('error');

    if (error) {
      toast.error(ERROR_MESSAGES[error] || 'Google login failed. Please try again.');
      return;
    }

    if (token && userData) {
      const user = parseUserParam(userData);
      if (user) {
        login(token, user);
        toast.success(`Welcome, ${user.name}! 🎌`);
        navigate('/', { replace: true });
      } else {
        toast.error('Login failed. Please try again.');
      }
    }
  }, [location.search, login, navigate]);

  // ── Normal browser Google login (website) ────────────────
  const handleGoogleSuccess = async (tokenResponse) => {
    setLoading(true);
    try {
      // Backend itself verifies the Google token server-side.
      const credential = tokenResponse?.access_token || tokenResponse?.credential;
      if (!credential) throw new Error('Missing Google credential');
      const res = await axios.post(`${API}/auth/google`, { credential });
      login(res.data.token, res.data.user);
      toast.success(`Welcome, ${res.data.user.name}! 🎌`);
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Google login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const googleLogin = useGoogleLogin({
    onSuccess: handleGoogleSuccess,
    onError: () => toast.error('Google login cancelled'),
  });

  // ── App Google login → external browser এ যাবে ──────────
  const handleAppGoogleLogin = () => {
    // source=app দিলে backend বুঝবে app থেকে এসেছে
    // callback এ deep link দিয়ে app এ ফিরবে
    window.location.href = `${BACKEND_URL}/api/auth/google-redirect?source=app`;
  };

  // ── Guest Login ──────────────────────────────────────────
  const handleGuestLogin = async () => {
    setLoading(true);
    try {
      const res = await axios.post(`${API}/auth/guest`);
      login(res.data.token, res.data.user);
      toast.success('Joined as guest! 👻');
      navigate('/chat');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to join as guest');
    } finally {
      setLoading(false);
    }
  };

  const inApp = isWebView();

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg-gradient)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Background */}
      <div style={{
        position: 'absolute', inset: 0, zIndex: 0,
        background: 'radial-gradient(ellipse at 20% 50%, rgba(56,189,248,0.15) 0%, transparent 60%), radial-gradient(ellipse at 80% 20%, rgba(125,211,252,0.1) 0%, transparent 60%)',
      }} />
      {[...Array(5)].map((_, i) => (
        <div key={i} style={{
          position: 'absolute',
          width: 200 + i * 100, height: 200 + i * 100,
          borderRadius: '50%',
          border: '1px solid rgba(56,189,248,0.05)',
          top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 0,
        }} />
      ))}

      <div style={{
        position: 'relative', zIndex: 1,
        background: 'var(--card)',
        border: '1px solid var(--border-glow)',
        borderRadius: 20,
        padding: 48,
        width: '100%',
        maxWidth: 440,
        boxShadow: '0 0 60px rgba(56,189,248,0.2)',
        animation: 'fadeIn 0.4s ease',
      }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 40 }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>⛩️</div>
          <h1 style={{
            fontFamily: 'var(--font-display)',
            fontSize: 28, fontWeight: 900,
            background: 'var(--gradient)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            letterSpacing: 2, marginBottom: 8,
          }}>OTAKU CHAT</h1>
          <p style={{ color: 'var(--text-dim)', fontSize: 14 }}>
            Random anonymous chat for anime lovers ✨
          </p>
        </div>

        {/* Google Login Button */}
        <button
          onClick={inApp ? handleAppGoogleLogin : () => googleLogin()}
          disabled={loading}
          style={{
            width: '100%', padding: '14px 20px', borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.1)',
            background: 'rgba(255,255,255,0.05)',
            color: 'var(--text)', fontSize: 15, fontWeight: 600,
            cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12,
            transition: 'all 0.2s', marginBottom: 16,
            fontFamily: 'var(--font-body)',
          }}
          onMouseEnter={e => !loading && (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
          onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
        >
          {loading ? <div className="spinner" style={{ width: 20, height: 20 }} /> : (
            <>
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continue with Google
              {inApp && (
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>(Browser)</span>
              )}
            </>
          )}
        </button>

        {/* Divider */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>or</span>
          <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        </div>

        {/* Guest Login */}
        <button
          onClick={handleGuestLogin}
          disabled={loading}
          className="btn btn-outline w-full"
          style={{ justifyContent: 'center', padding: '12px 20px', fontSize: 15 }}
        >
          👻 Join as Guest
        </button>

        <p style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center', marginTop: 24 }}>
          By continuing, you agree to our Terms of Service.<br />
          Guest accounts have limited features.
        </p>

        <div style={{ textAlign: 'center', marginTop: 20, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
          <Link to="/admin" style={{ color: 'var(--text-muted)', fontSize: 12, textDecoration: 'none' }}>
            🔐 Admin Panel
          </Link>
        </div>
      </div>
    </div>
  );
}
