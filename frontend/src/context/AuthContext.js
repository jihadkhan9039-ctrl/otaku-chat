// ================================
// AUTH CONTEXT - Global auth state
// ================================
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const AuthContext = createContext(null);
const API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState(localStorage.getItem('otaku_token'));

  // Set axios default header
  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      delete axios.defaults.headers.common['Authorization'];
    }
  }, [token]);

  const clearSession = useCallback(() => {
    localStorage.removeItem('otaku_token');
    setToken(null);
    setUser(null);
    delete axios.defaults.headers.common['Authorization'];
  }, []);

  // Load user on mount
  useEffect(() => {
    const loadUser = async () => {
      if (!token) { setLoading(false); return; }
      try {
        const res = await axios.get(`${API}/auth/me`);
        setUser(res.data);
      } catch (err) {
        // ✅ FIX: 401 (invalid token) বা 403 (banned) হলে session clear, network error এ না
        if (err.response?.status === 401 || err.response?.status === 403) {
          clearSession();
        }
      } finally {
        setLoading(false);
      }
    };
    loadUser();
  }, [token, clearSession]);

  const login = useCallback((newToken, userData) => {
    localStorage.setItem('otaku_token', newToken);
    axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
    setToken(newToken);
    setUser(userData);
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/auth/me`);
      setUser(res.data);
      return res.data;
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        clearSession();
      }
      return null;
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider value={{ user, setUser, token, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
