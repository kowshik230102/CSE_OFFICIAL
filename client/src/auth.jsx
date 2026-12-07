import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setCsrf, startEvents, stopEvents } from './lib.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, publicSettings: null });

  const refresh = useCallback(async () => {
    try {
      const r = await api.get('/api/auth/me');
      setCsrf(r.csrf);
      setState(s => ({ ...s, loading: false, user: r.user }));
      return r.user;
    } catch {
      setState(s => ({ ...s, loading: false, user: null }));
      return null;
    }
  }, []);

  useEffect(() => {
    refresh();
    const expired = () => { stopEvents(); setState(s => ({ ...s, user: null })); };
    window.addEventListener('auth:expired', expired);
    return () => window.removeEventListener('auth:expired', expired);
  }, [refresh]);

  // Public settings (institution name, routine grid, assessment rules) once signed in.
  useEffect(() => {
    if (!state.user || state.user.must_change_password) return;
    startEvents();
    api.get('/api/settings/public').then(p => setState(s => ({ ...s, publicSettings: p }))).catch(() => {});
  }, [state.user]);

  const login = useCallback(async (username, password) => {
    const r = await api.post('/api/auth/login', { username, password });
    setCsrf(r.csrf);
    setState(s => ({ ...s, user: r.user }));
    return r.user;
  }, []);

  // Signing out returns to the start page, so the next person who signs in on this device does not land on the
  // page the previous person had open. (When a session only expires, the page stays, so the same person can go on.)
  const navigate = useNavigate();
  const logout = useCallback(async () => {
    try { await api.post('/api/auth/logout'); } catch { /* signed out anyway */ }
    stopEvents();
    setCsrf('');
    setState(s => ({ ...s, user: null }));
    navigate('/', { replace: true });
  }, [navigate]);

  const value = useMemo(() => ({ ...state, login, logout, refresh, setUser: user => setState(s => ({ ...s, user })) }), [state, login, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
export const can = (user, perm) => !!user && Array.isArray(user.permissions) && user.permissions.includes(perm);
export function useCan() {
  const { user } = useAuth();
  return perm => can(user, perm);
}
