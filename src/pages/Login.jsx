import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Layers,
  Lock,
  Mail,
  ShieldCheck,
  Eye,
  EyeOff,
  ArrowLeft,
  AlertCircle,
  KeyRound
} from 'lucide-react';
import { useAuth, DEMO_CREDENTIALS } from '../context/AuthContext';
import ThemeToggle from '../components/ThemeToggle';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isAuthenticated, loading } = useAuth();

  // Initialize credentials (empty by default until entered or populated via Demo credentials button)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');

  // If already authenticated, redirect to /dashboard
  useEffect(() => {
    if (isAuthenticated) {
      const destination = location.state?.from?.pathname && location.state?.from?.pathname !== '/login'
        ? location.state.from.pathname
        : '/dashboard';
      navigate(destination, { replace: true });
    }
  }, [isAuthenticated, navigate, location]);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError('Please enter your email and password');
      return;
    }
    setError('');

    try {
      await login(email, password);
      const destination = location.state?.from?.pathname && location.state?.from?.pathname !== '/login'
        ? location.state.from.pathname
        : '/dashboard';
      navigate(destination, { replace: true });
    } catch (err) {
      const rawMsg = err?.message || '';
      if (rawMsg.toLowerCase().includes('invalid login credentials')) {
        setError('Invalid login credentials. Please check your email and password, or create an account.');
      } else if (rawMsg.toLowerCase().includes('email not confirmed')) {
        setError('Email not confirmed. Please check your email inbox to confirm your account before signing in.');
      } else if (rawMsg.toLowerCase().includes('fetch failed') || rawMsg.toLowerCase().includes('failed to fetch')) {
        setError('Could not connect to Supabase. Please verify your Supabase project URL and network connection.');
      } else {
        setError(rawMsg || 'Invalid email or password. Please verify your credentials.');
      }
    }
  };

  const handleFillDemo = () => {
    setEmail(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
    setError('');
  };

  return (
    <div className="login-page-wrapper">
      {/* Top Left: Back to Home / Landing */}
      <div className="login-top-left">
        <Link to="/landing" className="login-back-link" id="login-back-home-link">
          <ArrowLeft size={16} />
          <span>Product Overview</span>
        </Link>
      </div>

      {/* Top Right: Light / Dark Theme Switcher */}
      <div className="login-top-right">
        <ThemeToggle />
      </div>

      {/* Center: Login Card */}
      <div className="login-card fade-in">
        <div className="login-header">
          <Link to="/landing" style={{ textDecoration: 'none', display: 'inline-block' }}>
            <div className="login-logo-wrap">
              <div className="brand-icon" style={{ width: '52px', height: '52px', borderRadius: '14px', margin: '0 auto' }}>
                <Layers size={30} />
              </div>
            </div>
          </Link>
          <h1 style={{ fontSize: '1.65rem', marginBottom: '0.35rem', fontWeight: '700', letterSpacing: '-0.02em' }}>
            Sign in to DocFlow
          </h1>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Access your intelligent document workspace & dashboard
          </p>
        </div>

        {error && (
          <div
            className="login-error-alert"
            id="login-error-message"
            style={{
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#f87171',
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              fontSize: '0.86rem',
              marginBottom: '1.25rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}
          >
            <AlertCircle size={17} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email-input">Username or Email</label>
            <div className="search-input-wrapper">
              <Mail size={16} className="search-icon" />
              <input
                type="text"
                id="login-email-input"
                className="search-input"
                placeholder="Username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password-input">Password</label>
            <div className="search-input-wrapper" style={{ position: 'relative' }}>
              <Lock size={16} className="search-icon" />
              <input
                type={showPassword ? 'text' : 'password'}
                id="login-password-input"
                className="search-input"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                style={{ paddingRight: '2.5rem' }}
                required
              />
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowPassword((prev) => !prev)}
                title={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: '6px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '28px',
                  height: '28px',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer'
                }}
                id="toggle-password-visibility-btn"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                id="remember-me-checkbox"
              />
              <span>Remember me</span>
            </label>

            <button
              type="button"
              onClick={handleFillDemo}
              id="login-demo-credentials-btn"
              className="btn btn-secondary btn-sm"
              style={{
                fontSize: '0.76rem',
                padding: '0.28rem 0.65rem',
                borderRadius: '6px',
                fontWeight: '500',
                color: 'var(--text-muted)'
              }}
            >
              Demo credentials
            </button>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            id="login-submit-btn"
            style={{ width: '100%', padding: '0.85rem', marginTop: '0.4rem', fontSize: '0.95rem', fontWeight: '600' }}
            disabled={loading}
          >
            <KeyRound size={16} />
            <span>{loading ? 'Authenticating...' : 'Sign In with Credentials'}</span>
          </button>
        </form>

        {/* Link to Sign Up */}
        <div
          style={{
            marginTop: '1.5rem',
            paddingTop: '1.15rem',
            borderTop: '1px solid var(--border-color)',
            textAlign: 'center',
            fontSize: '0.86rem',
            color: 'var(--text-muted)'
          }}
        >
          <span>Don't have an account? </span>
          <Link
            to="/signup"
            id="login-switch-to-signup"
            style={{
              color: 'var(--accent-primary)',
              fontWeight: '600',
              textDecoration: 'none'
            }}
          >
            Sign up
          </Link>
        </div>

        {/* Security / Privacy Message Footer */}
        <div
          style={{
            marginTop: '0.75rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.45rem',
            fontSize: '0.76rem',
            color: 'var(--text-subtle)'
          }}
        >
          <ShieldCheck size={14} color="#34d399" />
          <span>Encrypted & securely stored</span>
        </div>
      </div>
    </div>
  );
}
