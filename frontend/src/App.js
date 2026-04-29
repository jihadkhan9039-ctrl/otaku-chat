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
  if (loading) return <div className="flex-center" style={{ height: '100vh' }}><div className="spinner" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
};

// Bottom Navigation Component
const BottomNav = () => {
  const location = useLocation();
  const isActive = (path) => location.pathname === path;

  return (
    <div className="mobile-nav">
      <Link to="/" className={`nav-item ${isActive('/') ? 'active' : ''}`}>
        <span>🏠</span>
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

// Main Layout to handle Conditional BottomNav
const MainLayout = () => {
  const location = useLocation();
  // এখানে চেক হচ্ছে ইউজার চ্যাট পেজে আছে কি না
  const isChatPage = location.pathname === '/chat';

  return (
    <>
      <Navbar />
      <div className="main-content">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/shop" element={<ProtectedRoute><ShopPage /></ProtectedRoute>} />
          <Route path="/market" element={<ProtectedRoute><MarketPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        </Routes>
      </div>
      {/* চ্যাট পেজে থাকলে বটম নেভবার রেন্ডার হবে না */}
      {!isChatPage && <BottomNav />}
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
        {/* বাকি সব পেজ MainLayout এর ভেতর দিয়ে যাবে */}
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
