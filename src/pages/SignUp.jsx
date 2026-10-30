import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Layers,
  Lock,
  Mail,
  User,
  Calendar,
  ShieldCheck,
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  KeyRound,
  RotateCw,
  Check
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabaseClient';
import ThemeToggle from '../components/ThemeToggle';

export default function SignUp() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  // Current Step: 1 = Personal Details, 2 = Verification, 3 = Password, 4 = Success
  const [currentStep, setCurrentStep] = useState(1);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    dob: '',
    password: '',
    confirmPassword: ''
  });

  // Password visibility
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Verification Code State (6 digits)
  const [verificationCode, setVerificationCode] = useState(['', '', '', '', '', '']);
  const [resendTimer, setResendTimer] = useState(30);
  const [isResendDisabled, setIsResendDisabled] = useState(true);
  const [resendNotice, setResendNotice] = useState('');

  // UI / Error State
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Refs for 6-digit code inputs
  const codeInputsRef = useRef([]);

  // Redirect if already logged in (unless on success step)
  useEffect(() => {
    if (isAuthenticated && currentStep !== 4) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, currentStep, navigate]);

  // Resend Timer countdown effect
  useEffect(() => {
    let timer;
    if (currentStep === 2 && resendTimer > 0) {
      timer = setInterval(() => {
        setResendTimer((prev) => {
          if (prev <= 1) {
            setIsResendDisabled(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [currentStep, resendTimer]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  // ----------------------------------------------------
  // STEP 1 VALIDATION & SUBMISSION
  // ----------------------------------------------------
  const handleStep1Submit = async (e) => {
    e?.preventDefault();
    setError('');

    if (!formData.name.trim()) {
      setError('Please enter your full name');
      return;
    }
    if (formData.name.trim().length < 2) {
      setError('Full name must be at least 2 characters');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim() || !emailRegex.test(formData.email.trim())) {
      setError('Please enter a valid email address');
      return;
    }

    if (!formData.dob) {
      setError('Please select your date of birth');
      return;
    }

    const dobDate = new Date(formData.dob);
    const today = new Date();
    if (dobDate >= today) {
      setError('Date of birth must be in the past');
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanEmail = formData.email.trim().toLowerCase();
      const cleanName = formData.name.trim();

      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
          data: {
            full_name: cleanName,
            name: cleanName,
            dob: formData.dob
          }
        }
      });

      if (otpError) {
        setIsSubmitting(false);
        const msg = otpError.message || '';
        if (msg.toLowerCase().includes('fetch failed') || msg.toLowerCase().includes('failed to fetch')) {
          setError('Could not connect to Supabase. Please verify your Supabase project URL and network connection.');
        } else if (msg.toLowerCase().includes('rate limit')) {
          setError('Email rate limit exceeded. Please wait a few minutes before trying again.');
        } else {
          setError(msg || 'Failed to send verification email.');
        }
        return;
      }

      setIsSubmitting(false);
      setCurrentStep(2);
      setResendTimer(30);
      setIsResendDisabled(true);
      setResendNotice(`Verification code sent to ${cleanEmail}`);
      setTimeout(() => setResendNotice(''), 4000);

      setTimeout(() => {
        codeInputsRef.current[0]?.focus();
      }, 150);
    } catch (err) {
      setIsSubmitting(false);
      setError(err?.message || 'Failed to send verification code. Please check your Supabase configuration.');
    }
  };

  // ----------------------------------------------------
  // STEP 2: CODE INPUT & VERIFICATION
  // ----------------------------------------------------
  const handleCodeChange = (index, value) => {
    const cleanVal = value.replace(/\D/g, '');
    if (!cleanVal && value !== '') return;

    const newCode = [...verificationCode];
    newCode[index] = cleanVal.slice(-1);
    setVerificationCode(newCode);
    if (error) setError('');

    if (cleanVal && index < 5) {
      codeInputsRef.current[index + 1]?.focus();
    }
  };

  const handleCodeKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !verificationCode[index] && index > 0) {
      codeInputsRef.current[index - 1]?.focus();
    }
  };

  const handleCodePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pastedData) {
      const newCode = [...verificationCode];
      for (let i = 0; i < 6; i++) {
        newCode[i] = pastedData[i] || '';
      }
      setVerificationCode(newCode);
      if (pastedData.length === 6) {
        codeInputsRef.current[5]?.focus();
      } else {
        codeInputsRef.current[pastedData.length]?.focus();
      }
    }
  };

  const handleResendCode = async () => {
    if (isResendDisabled) return;
    setError('');
    try {
      const cleanEmail = formData.email.trim().toLowerCase();
      const cleanName = formData.name.trim();

      const { error: resendError } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
          data: {
            full_name: cleanName,
            name: cleanName,
            dob: formData.dob
          }
        }
      });

      if (resendError) {
        setError(resendError.message);
        return;
      }

      setVerificationCode(['', '', '', '', '', '']);
      setResendTimer(30);
      setIsResendDisabled(true);
      setResendNotice('A new verification code has been sent to your email');
      setTimeout(() => setResendNotice(''), 4000);
      codeInputsRef.current[0]?.focus();
    } catch (err) {
      setError(err?.message || 'Failed to resend verification code');
    }
  };

  const handleStep2Verify = async (e) => {
    e?.preventDefault();
    const fullCode = verificationCode.join('').trim();
    if (fullCode.length !== 6) {
      setError('Please enter the complete 6-digit verification code');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const cleanEmail = formData.email.trim().toLowerCase();
      let { data: verifyData, error: verifyError } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: fullCode,
        type: 'email'
      });

      if (verifyError && (verifyError.message?.toLowerCase().includes('signup') || verifyError.message?.toLowerCase().includes('type'))) {
        const fallback = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: fullCode,
          type: 'signup'
        });
        if (!fallback.error) {
          verifyData = fallback.data;
          verifyError = null;
        }
      }

      // Check whether verification succeeded and session or user exists
      if (verifyError || (!verifyData?.session && !verifyData?.user)) {
        setIsSubmitting(false);
        setError(verifyError?.message || 'Invalid or expired verification code. Please check your email.');
        return;
      }

      setIsSubmitting(false);
      setError('');
      setCurrentStep(3);
    } catch (err) {
      setIsSubmitting(false);
      setError(err?.message || 'Verification failed. Please try again.');
    }
  };

  // ----------------------------------------------------
  // STEP 3: PASSWORD VALIDATION & SUBMISSION
  // ----------------------------------------------------
  const passLengthValid = formData.password.length >= 8;
  const passUppercaseValid = /[A-Z]/.test(formData.password);
  const passNumberValid = /[0-9]/.test(formData.password);
  const passMatchValid = formData.password && formData.password === formData.confirmPassword;

  const handleStep3Submit = async (e) => {
    e?.preventDefault();
    setError('');

    if (!passLengthValid) {
      setError('Password must be at least 8 characters long');
      return;
    }
    if (!passUppercaseValid) {
      setError('Password must contain at least one uppercase letter');
      return;
    }
    if (!passNumberValid) {
      setError('Password must contain at least one number');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Verify that an active session exists
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!currentSession) {
        setIsSubmitting(false);
        setError('Verification session expired. Please verify your email code again.');
        setCurrentStep(2);
        return;
      }

      // 2. Update user with password and profile metadata
      const cleanName = formData.name.trim();
      const { data: updateData, error: updateError } = await supabase.auth.updateUser({
        password: formData.password,
        data: {
          full_name: cleanName,
          name: cleanName,
          dob: formData.dob
        }
      });

      if (updateError || !updateData?.user) {
        setIsSubmitting(false);
        setError(updateError?.message || 'Failed to save account password. Please try again.');
        return;
      }

      // 3. Confirm that an active session is in place with the updated credentials
      const { data: { session: confirmedSession } } = await supabase.auth.getSession();
      if (!confirmedSession) {
        // Attempt sign in to guarantee session existence
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: formData.email.trim().toLowerCase(),
          password: formData.password
        });
        if (signInErr) {
          setIsSubmitting(false);
          setError('Password set, but failed to establish authenticated session: ' + signInErr.message);
          return;
        }
      }

      setIsSubmitting(false);
      setError('');
      setCurrentStep(4);
    } catch (err) {
      setIsSubmitting(false);
      setError(err?.message || 'Failed to create password. Please try again.');
    }
  };

  // ----------------------------------------------------
  // STEP 4: GO TO DASHBOARD
  // ----------------------------------------------------
  const handleGoToDashboard = async () => {
    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        const { error: signError } = await supabase.auth.signInWithPassword({
          email: formData.email.trim().toLowerCase(),
          password: formData.password
        });
        if (signError) {
          setIsSubmitting(false);
          setError('Session could not be verified. Please sign in with your credentials.');
          navigate('/login', { replace: true });
          return;
        }
      }
      setIsSubmitting(false);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setIsSubmitting(false);
      setError('Please sign in to access your dashboard.');
      navigate('/login', { replace: true });
    }
  };

  return (
    <div className="login-page-wrapper">
      {/* Top Left: Back to Home / Landing */}
      <div className="login-top-left">
        <Link to="/landing" className="login-back-link" id="signup-back-home-link">
          <ArrowLeft size={16} />
          <span>Product Overview</span>
        </Link>
      </div>

      {/* Top Right: Light / Dark Theme Switcher */}
      <div className="login-top-right">
        <ThemeToggle />
      </div>

      {/* Center: Sign Up Card */}
      <div className="login-card signup-card fade-in">
        {/* Progress Stepper Header (Only shown during steps 1-3) */}
        {currentStep <= 3 && (
          <div className="signup-stepper-container">
            <div className="signup-stepper">
              {/* Step 1 Indicator */}
              <div className={`stepper-item ${currentStep === 1 ? 'active' : ''} ${currentStep > 1 ? 'completed' : ''}`}>
                <div className="stepper-circle">
                  {currentStep > 1 ? <Check size={14} /> : 1}
                </div>
                <span className="stepper-label">Details</span>
              </div>

              <div className={`stepper-line ${currentStep > 1 ? 'completed' : ''}`} />

              {/* Step 2 Indicator */}
              <div className={`stepper-item ${currentStep === 2 ? 'active' : ''} ${currentStep > 2 ? 'completed' : ''}`}>
                <div className="stepper-circle">
                  {currentStep > 2 ? <Check size={14} /> : 2}
                </div>
                <span className="stepper-label">Verify</span>
              </div>

              <div className={`stepper-line ${currentStep > 2 ? 'completed' : ''}`} />

              {/* Step 3 Indicator */}
              <div className={`stepper-item ${currentStep === 3 ? 'active' : ''}`}>
                <div className="stepper-circle">3</div>
                <span className="stepper-label">Password</span>
              </div>
            </div>
          </div>
        )}

        {/* Header Logo & Title */}
        <div className="login-header" style={{ marginBottom: currentStep === 4 ? '1.5rem' : '1.5rem' }}>
          {currentStep !== 4 && (
            <Link to="/landing" style={{ textDecoration: 'none', display: 'inline-block' }}>
              <div className="login-logo-wrap">
                <div className="brand-icon" style={{ width: '48px', height: '48px', borderRadius: '13px', margin: '0 auto' }}>
                  <Layers size={26} />
                </div>
              </div>
            </Link>
          )}

          {currentStep === 1 && (
            <>
              <h1 style={{ fontSize: '1.55rem', marginBottom: '0.35rem', fontWeight: '700', letterSpacing: '-0.02em' }}>
                Create your DocFlow account
              </h1>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                Step 1: Enter your personal details to get started
              </p>
            </>
          )}

          {currentStep === 2 && (
            <>
              <h1 style={{ fontSize: '1.55rem', marginBottom: '0.35rem', fontWeight: '700', letterSpacing: '-0.02em' }}>
                Verify your email
              </h1>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                We’ve sent a 6-digit verification code to <br />
                <strong style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{formData.email}</strong>
              </p>
            </>
          )}

          {currentStep === 3 && (
            <>
              <h1 style={{ fontSize: '1.55rem', marginBottom: '0.35rem', fontWeight: '700', letterSpacing: '-0.02em' }}>
                Create your password
              </h1>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                Choose a strong password to protect your DocFlow account
              </p>
            </>
          )}
        </div>

        {/* Global Error Alert */}
        {error && (
          <div
            className="login-error-alert"
            id="signup-error-message"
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

        {/* Resend Notice Toast */}
        {resendNotice && (
          <div
            style={{
              background: 'rgba(99, 102, 241, 0.12)',
              border: '1px solid rgba(99, 102, 241, 0.3)',
              color: 'var(--accent-primary)',
              padding: '0.65rem 0.9rem',
              borderRadius: '10px',
              fontSize: '0.82rem',
              marginBottom: '1.15rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}
          >
            <Sparkles size={15} style={{ flexShrink: 0 }} />
            <span>{resendNotice}</span>
          </div>
        )}

        {/* ---------------------------------------------------- */}
        {/* STEP 1: PERSONAL DETAILS FORM */}
        {/* ---------------------------------------------------- */}
        {currentStep === 1 && (
          <form onSubmit={handleStep1Submit} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="signup-name-input">Full Name</label>
              <div className="search-input-wrapper">
                <User size={16} className="search-icon" />
                <input
                  type="text"
                  id="signup-name-input"
                  name="name"
                  className="search-input"
                  placeholder="e.g. Alex Morgan"
                  value={formData.name}
                  onChange={handleChange}
                  autoComplete="name"
                  autoFocus
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="signup-email-input">Email Address</label>
              <div className="search-input-wrapper">
                <Mail size={16} className="search-icon" />
                <input
                  type="email"
                  id="signup-email-input"
                  name="email"
                  className="search-input"
                  placeholder="e.g. alex@company.com"
                  value={formData.email}
                  onChange={handleChange}
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="signup-dob-input">Date of Birth</label>
              <div className="search-input-wrapper">
                <Calendar size={16} className="search-icon" />
                <input
                  type="date"
                  id="signup-dob-input"
                  name="dob"
                  className="search-input"
                  value={formData.dob}
                  onChange={handleChange}
                  max={new Date().toISOString().split('T')[0]}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              id="signup-step1-continue-btn"
              style={{
                width: '100%',
                padding: '0.85rem',
                marginTop: '0.4rem',
                fontSize: '0.95rem',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem'
              }}
            >
              <span>Continue</span>
              <ArrowRight size={16} />
            </button>
          </form>
        )}

        {/* ---------------------------------------------------- */}
        {/* STEP 2: EMAIL VERIFICATION */}
        {/* ---------------------------------------------------- */}
        {currentStep === 2 && (
          <form onSubmit={handleStep2Verify} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div className="form-group">
              <label className="form-label" style={{ textAlign: 'center', display: 'block', marginBottom: '0.75rem' }}>
                Enter 6-Digit Code
              </label>
              <div
                className="otp-inputs-wrapper"
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  marginBottom: '0.5rem'
                }}
                onPaste={handleCodePaste}
              >
                {verificationCode.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => (codeInputsRef.current[idx] = el)}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleCodeChange(idx, e.target.value)}
                    onKeyDown={(e) => handleCodeKeyDown(idx, e)}
                    className="otp-input"
                    id={`otp-input-${idx}`}
                  />
                ))}
              </div>

              {/* Email OTP Info Pill */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px dashed rgba(255, 255, 255, 0.15)',
                  borderRadius: '8px',
                  padding: '0.5rem 0.75rem',
                  marginTop: '0.75rem',
                  fontSize: '0.78rem',
                  color: 'var(--text-muted)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Sparkles size={14} color="#818cf8" />
                  <span>Enter the 6-digit confirmation code sent to your inbox</span>
                </div>
              </div>
            </div>

            {/* Resend & Timer */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.84rem' }}>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setCurrentStep(1);
                }}
                className="btn-link"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  color: 'var(--text-muted)',
                  fontSize: '0.82rem',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0
                }}
              >
                <ArrowLeft size={14} />
                <span>Change Email</span>
              </button>

              <button
                type="button"
                onClick={handleResendCode}
                disabled={isResendDisabled}
                className="btn-link"
                id="signup-resend-code-btn"
                style={{
                  color: isResendDisabled ? 'var(--text-subtle)' : 'var(--accent-primary)',
                  cursor: isResendDisabled ? 'not-allowed' : 'pointer',
                  fontSize: '0.82rem',
                  background: 'none',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  fontWeight: '500'
                }}
              >
                <RotateCw size={13} className={isResendDisabled ? '' : 'spin-hover'} />
                <span>{isResendDisabled ? `Resend in ${resendTimer}s` : 'Resend Code'}</span>
              </button>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              id="signup-verify-code-btn"
              style={{
                width: '100%',
                padding: '0.85rem',
                fontSize: '0.95rem',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem'
              }}
            >
              <span>Verify & Continue</span>
              <ArrowRight size={16} />
            </button>
          </form>
        )}

        {/* ---------------------------------------------------- */}
        {/* STEP 3: CREATE PASSWORD */}
        {/* ---------------------------------------------------- */}
        {currentStep === 3 && (
          <form onSubmit={handleStep3Submit} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="signup-password-input">Password</label>
              <div className="search-input-wrapper" style={{ position: 'relative' }}>
                <Lock size={16} className="search-icon" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="signup-password-input"
                  name="password"
                  className="search-input"
                  placeholder="Enter strong password"
                  value={formData.password}
                  onChange={handleChange}
                  autoComplete="new-password"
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
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="signup-confirm-password-input">Confirm Password</label>
              <div className="search-input-wrapper" style={{ position: 'relative' }}>
                <Lock size={16} className="search-icon" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  id="signup-confirm-password-input"
                  name="confirmPassword"
                  className="search-input"
                  placeholder="Re-enter password"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  autoComplete="new-password"
                  style={{ paddingRight: '2.5rem' }}
                  required
                />
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  title={showConfirmPassword ? 'Hide password' : 'Show password'}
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
                >
                  {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Password Requirements Checklist */}
            <div
              className="password-requirements-box"
              style={{
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '10px',
                padding: '0.75rem 0.9rem',
                fontSize: '0.8rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem'
              }}
            >
              <div style={{ color: 'var(--text-muted)', fontWeight: '600', marginBottom: '0.2rem' }}>
                Password Requirements:
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: passLengthValid ? '#34d399' : 'var(--text-subtle)' }}>
                <CheckCircle2 size={14} color={passLengthValid ? '#34d399' : 'var(--text-subtle)'} />
                <span>At least 8 characters</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: passUppercaseValid ? '#34d399' : 'var(--text-subtle)' }}>
                <CheckCircle2 size={14} color={passUppercaseValid ? '#34d399' : 'var(--text-subtle)'} />
                <span>One uppercase letter</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: passNumberValid ? '#34d399' : 'var(--text-subtle)' }}>
                <CheckCircle2 size={14} color={passNumberValid ? '#34d399' : 'var(--text-subtle)'} />
                <span>One number</span>
              </div>
              {formData.confirmPassword && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: passMatchValid ? '#34d399' : '#f87171' }}>
                  <CheckCircle2 size={14} color={passMatchValid ? '#34d399' : '#f87171'} />
                  <span>{passMatchValid ? 'Passwords match' : 'Passwords do not match'}</span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.2rem' }}>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setCurrentStep(2);
                }}
                className="btn-link"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  color: 'var(--text-muted)',
                  fontSize: '0.82rem',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0
                }}
              >
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              id="signup-create-account-btn"
              disabled={isSubmitting}
              style={{
                width: '100%',
                padding: '0.85rem',
                fontSize: '0.95rem',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem'
              }}
            >
              <KeyRound size={16} />
              <span>{isSubmitting ? 'Creating Account...' : 'Create Account →'}</span>
            </button>
          </form>
        )}

        {/* ---------------------------------------------------- */}
        {/* STEP 4: SUCCESS SCREEN */}
        {/* ---------------------------------------------------- */}
        {currentStep === 4 && (
          <div className="signup-success-container fade-in" style={{ textAlign: 'center', padding: '0.75rem 0' }}>
            <div className="signup-success-icon-wrap" style={{ margin: '0 auto 1.5rem auto' }}>
              <div className="signup-success-circle">
                <CheckCircle2 size={44} color="#10b981" />
              </div>
            </div>

            <h1 style={{ fontSize: '1.75rem', fontWeight: '700', marginBottom: '0.75rem', letterSpacing: '-0.02em' }}>
              Welcome to DocFlow!
            </h1>

            <p style={{ fontSize: '0.92rem', color: 'var(--text-muted)', lineHeight: '1.6', marginBottom: '1.85rem' }}>
              Thank you for choosing DocFlow. Your account is ready — your intelligent document workspace starts here.
            </p>

            {/* Quick Profile Snapshot */}
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '12px',
                padding: '0.9rem 1.1rem',
                marginBottom: '1.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.85rem',
                textAlign: 'left'
              }}
            >
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontWeight: '700',
                  fontSize: '1rem',
                  flexShrink: 0
                }}
              >
                {formData.name.charAt(0).toUpperCase() || 'U'}
              </div>
              <div style={{ overflow: 'hidden' }}>
                <div style={{ fontWeight: '600', fontSize: '0.92rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                  {formData.name || 'DocFlow User'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                  {formData.email}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              id="signup-goto-dashboard-btn"
              onClick={handleGoToDashboard}
              disabled={isSubmitting}
              style={{
                width: '100%',
                padding: '0.9rem',
                fontSize: '1rem',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem'
              }}
            >
              <span>Go to Dashboard</span>
              <ArrowRight size={17} />
            </button>
          </div>
        )}

        {/* Bottom Link: Already have an account? (Steps 1-3) */}
        {currentStep <= 3 && (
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
            <span>Already have an account? </span>
            <Link
              to="/login"
              id="signup-switch-to-login"
              style={{
                color: 'var(--accent-primary)',
                fontWeight: '600',
                textDecoration: 'none'
              }}
            >
              Sign in
            </Link>
          </div>
        )}

        {/* Security / Privacy Message Footer */}
        {currentStep <= 3 && (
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
        )}
      </div>
    </div>
  );
}
