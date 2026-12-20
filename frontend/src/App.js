// ================================
// APP.JS - JinnChat Edition (Jihad's Creation)
// ================================
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';

// Pages
import HomePage from './pages/HomePage';
import ChatPage from './pages/ChatPage';
import ShopPage from './pages/ShopPage';
import ProfilePage from './pages/ProfilePage';
import MarketPage from './pages/MarketPage';
import LoginPage from './pages/LoginPage';
import AdminPage from './pages/AdminPage';
import Navbar from './components/Navbar';
import { GOOGLE_CLIENT_ID } from './config';

// Protected Route wrapper
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex-center" style={{ height: '100vh' }}><div className="spinner" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
};

// Navbar wrapper — chat page e hide hobe
function NavbarWrapper() {
  const location = useLocation();
  const isChat = location.pathname === '/chat';
  return !isChat ? <Navbar /> : null;
}

function AppContent() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#0a1a30',
            color: '#e6f4ff',
            border: '1px solid rgba(125, 211, 252, 0.35)',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45), 0 0 18px rgba(56, 189, 248, 0.15)',
          },
          success: { iconTheme: { primary: '#38bdf8', secondary: '#0a1a30' } },
          error: { iconTheme: { primary: '#ef4444', secondary: '#0a1a30' } },
        }}
      />
      <Routes>
        {/* Public */}
        <Route path="/login" element={<LoginPage />} />

        {/* Admin Panel */}
        <Route path="/admin/*" element={<AdminPage />} />

        {/* Chat — fullscreen, no navbar */}
        <Route path="/chat" element={<ChatPage />} />

        {/* Main App with Navbar */}
        <Route path="/*" element={
          <>
            <NavbarWrapper />
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/shop" element={
                <ProtectedRoute><ShopPage /></ProtectedRoute>
              } />
              <Route path="/market" element={
                <ProtectedRoute><MarketPage /></ProtectedRoute>
              } />
              <Route path="/profile" element={
                <ProtectedRoute><ProfilePage /></ProtectedRoute>
              } />
            </Routes>
          </>
        } />
      </Routes>
    </BrowserRouter>
  );
}

function App() {
  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </GoogleOAuthProvider>
  );
}

export default App;
