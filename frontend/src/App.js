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
            background: '#1a1a2e',
            color: '#e2e8f0',
            border: '1px solid rgba(124, 58, 237, 0.3)',
          },
          success: { iconTheme: { primary: '#10b981', secondary: '#1a1a2e' } },
          error: { iconTheme: { primary: '#ef4444', secondary: '#1a1a2e' } },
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
    <GoogleOAuthProvider clientId={process.env.REACT_APP_GOOGLE_CLIENT_ID || 'YOUR_CLIENT_ID'}>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </GoogleOAuthProvider>
  );
}

export default App;
