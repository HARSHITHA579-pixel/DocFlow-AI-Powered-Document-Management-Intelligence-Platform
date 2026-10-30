import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient';

const AuthContext = createContext();

export const DEMO_CREDENTIALS = {
  email: 'demo@docflow.com',
  password: 'DocFlow123',
  name: 'Demo User',
  role: 'Workspace Owner',
  avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80'
};

const formatUser = (sbUser) => {
  if (!sbUser) return null;
  const meta = sbUser.user_metadata || {};
  const fullName = meta.full_name || meta.name || sbUser.email?.split('@')[0] || 'DocFlow User';
  return {
    id: sbUser.id,
    email: sbUser.email,
    name: fullName,
    dob: meta.dob || '',
    role: meta.role || 'Workspace Owner',
    avatar: meta.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(fullName)}&backgroundColor=6366f1,8b5cf6,3b82f6`,
    rawUser: sbUser
  };
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Initialize and restore session from Supabase
  useEffect(() => {
    let mounted = true;

    // 1. Restore existing session on mount
    supabase.auth.getSession().then(({ data: { session: initialSession }, error }) => {
      if (!mounted) return;
      if (error) {
        console.error('Error fetching Supabase session:', error);
      }
      setSession(initialSession);
      setUser(formatUser(initialSession?.user));
      setLoading(false);
    }).catch((err) => {
      if (!mounted) return;
      console.warn('Failed to restore Supabase session:', err);
      setLoading(false);
    });

    // 2. Subscribe to auth state updates (SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (!mounted) return;
      setSession(currentSession);
      setUser(formatUser(currentSession?.user));
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  const login = useCallback(async (email, password) => {
    setLoading(true);
    try {
      const cleanEmail = (email || '').trim().toLowerCase();
      const exactPassword = password ?? '';

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: exactPassword
      });

      if (error) {
        throw error;
      }

      setSession(data.session);
      setUser(formatUser(data.user));
      return data;
    } finally {
      setLoading(false);
    }
  }, []);

  const signup = useCallback(async ({ name, email, dob, password }) => {
    setLoading(true);
    try {
      const cleanName = (name || '').trim();
      const cleanEmail = (email || '').trim().toLowerCase();

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName,
            name: cleanName,
            dob: dob || ''
          }
        }
      });

      if (error) {
        throw error;
      }

      if (data.session) {
        setSession(data.session);
        setUser(formatUser(data.user));
      }

      return data;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('Supabase signOut error:', e);
    } finally {
      setSession(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: !!session && !!user,
        session,
        user,
        loading,
        login,
        signup,
        logout,
        demoCredentials: DEMO_CREDENTIALS
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

