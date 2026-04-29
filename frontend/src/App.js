import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import './App.css';

// Pages
import HomePage from './pages/HomePage';
import ChatPage from './pages/ChatPage';
import ShopPage from './pages/ShopPage';
import ProfilePage from './pages/ProfilePage';
import MarketPage from './pages/MarketPage';
import LoginPage from './pages/LoginPage';
import AdminPage from './pages/AdminPage';
import Navbar from './components/Navbar';

// Protected Route wrapper
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="flex-center" style={{ height: '100vh' }}>
      <div className="spinner" />
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  return children;
};

// Bottom Navigation Component
const BottomNav = () => {
  const location = useLocation();
  const isActive = (path) => location.pathname === path;

  // ✅ Chat page এ bottom nav সম্পূর্ণ hide
  if (location.pathname === '/chat') return null;

  return (
    <div className="mobile-nav">
      <Link to="/" className={`nav-item ${isActive('/') ? 'active' : ''}`}>
        <span>⛩️</span>
        <p>Home</p>
      </Link>
      <Link to="/chat" className={`nav-item ${isActive('/chat') ? 'active' : ''}`}>
        <span>💬</span>
        <p>Chat</p>
      </Link>
      <Link to="/shop" className={`nav-item ${isActive('/shop') ? 'active' : ''}`}>
        <span>🛒</span>
        <p>Shop</p>
      </Link>
      <Link to="/market" className={`nav-item ${isActive('/market') ? 'active' : ''}`}>
        <span>💎</span>
        <p>Market</p>
      </Link>
      <Link to="/profile" className={`nav-item ${isActive('/profile') ? 'active' : ''}`}>
        <span>👤</span>
        <p>Profile</p>
      </Link>
    </div>
  );
};

// Main Layout
const MainLayout = () => {
  const location = useLocation();
  const isChatPage = location.pathname === '/chat';

  return (
    <>
      {/* ✅ Navbar — chat page এ Navbar.js এর ভেতর থেকেই null return করবে */}
      <Navbar />

      {/* ✅ Chat page এ padding-bottom থাকবে না, অন্য page এ থাকবে */}
      <div className="main-content" style={isChatPage ? { paddingBottom: 0 } : {}}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/shop" element={<ProtectedRoute><ShopPage /></ProtectedRoute>} />
          <Route path="/market" element={<ProtectedRoute><MarketPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        </Routes>
      </div>

      {/* ✅ Chat page এ BottomNav দেখাবে না */}
      <BottomNav />
    </>
  );
};

function AppContent() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#1a1a2e',
            color: '#e2e8f0',
            border: '1px solid rgba(124, 58, 237, 0.3)',
          },
          success: { iconTheme: { primary: '#10b981', secondary: '#1a1a2e' } },
          error: { iconTheme: { primary: '#ef4444', secondary: '#1a1a2e' } },
        }}
      />

      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin/*" element={<AdminPage />} />
        {/* বাকি সব পেজ MainLayout এর ভেতর দিয়ে যাবে */}
        <Route path="/*" element={<MainLayout />} />
      </Routes>
    </BrowserRouter>
  );
}

function App() {
  return (
    <GoogleOAuthProvider clientId={process.env.REACT_APP_GOOGLE_CLIENT_ID || 'YOUR_CLIENT_ID'}>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </GoogleOAuthProvider>
  );
}

export default App;
