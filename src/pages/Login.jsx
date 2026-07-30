import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, KeyRound, ArrowLeft, CheckCircle2 } from 'lucide-react';

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  // Forgot password state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [resetDevUrl, setResetDevUrl] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await response.json();
      if (data.success) {
        onLogin(data.user);
        navigate('/');
      } else {
        setError(data.error || 'Invalid email or password');
      }
    } catch (err) {
      setError('Failed to connect to server');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');
    setResetDevUrl('');
    setIsSendingReset(true);

    try {
      const response = await fetch('/api/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail })
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setForgotSuccess(data.message || 'Password reset link has been sent to your email.');
        if (data.resetUrl) {
          setResetDevUrl(data.resetUrl);
        }
      } else {
        setForgotError(data.error || 'Failed to request password reset link.');
      }
    } catch (err) {
      setForgotError('Failed to connect to server');
    } finally {
      setIsSendingReset(false);
    }
  };

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      width: '100vw',
      background: 'var(--bg-color)',
      padding: '1rem',
      position: 'absolute',
      top: 0,
      left: 0,
      zIndex: 1000
    }}>
      <div className="card animate-fade-in" style={{
        width: '100%',
        maxWidth: '420px',
        padding: '2.5rem',
        textAlign: 'center',
        boxShadow: '0 20px 40px rgba(0,0,0,0.2)'
      }}>

        {/* Logo / Branding */}
        <div style={{ marginBottom: '2rem' }}>
          <img src="/logo.png" alt="Gulkis Logo" style={{ height: '80px', width: 'auto', marginBottom: '1rem', objectFit: 'contain' }} />
          <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.75rem' }}>
            {showForgotModal ? 'Reset Password' : 'Welcome Back'}
          </h1>
          <p className="text-secondary" style={{ margin: 0 }}>
            {showForgotModal ? 'Enter your email to receive a password reset link' : 'Please sign in to continue'}
          </p>
        </div>

        {showForgotModal ? (
          <form onSubmit={handleForgotSubmit} style={{ textAlign: 'left' }}>
            {forgotError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.1)',
                color: '#ef4444',
                padding: '0.75rem',
                borderRadius: 'var(--radius-sm)',
                marginBottom: '1.5rem',
                fontSize: '0.875rem',
                textAlign: 'center',
                border: '1px solid rgba(239, 68, 68, 0.2)'
              }}>
                {forgotError}
              </div>
            )}

            {forgotSuccess && (
              <div style={{
                background: 'rgba(16, 185, 129, 0.1)',
                color: '#10b981',
                padding: '0.75rem',
                borderRadius: 'var(--radius-sm)',
                marginBottom: '1.5rem',
                fontSize: '0.875rem',
                textAlign: 'center',
                border: '1px solid rgba(16, 185, 129, 0.2)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: resetDevUrl ? '0.5rem' : '0' }}>
                  <CheckCircle2 size={18} />
                  <span>{forgotSuccess}</span>
                </div>
                {resetDevUrl && (
                  <div style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px dashed rgba(16, 185, 129, 0.3)', wordBreak: 'break-all', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                    <strong>Direct Link (Dev Mode):</strong><br />
                    <a href={resetDevUrl} style={{ color: '#3b82f6', textDecoration: 'underline' }}>
                      Click here to reset password
                    </a>
                  </div>
                )}
              </div>
            )}

            <div className="form-group mb-6">
              <label className="form-label">Email Address</label>
              <input
                required
                type="email"
                className="form-input"
                value={resetEmail}
                onChange={e => setResetEmail(e.target.value)}
                placeholder="name@gulkis.com"
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSendingReset}
              style={{ width: '100%', padding: '0.75rem', fontSize: '1rem', marginBottom: '1rem' }}
            >
              {isSendingReset ? 'Sending Link...' : 'Send Reset Link'}
            </button>

            <div style={{ textAlign: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  setShowForgotModal(false);
                  setForgotError('');
                  setForgotSuccess('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '0.875rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}
              >
                <ArrowLeft size={16} /> Back to Sign In
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmit} style={{ textAlign: 'left' }}>
            {error && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.1)',
                color: '#ef4444',
                padding: '0.75rem',
                borderRadius: 'var(--radius-sm)',
                marginBottom: '1.5rem',
                fontSize: '0.875rem',
                textAlign: 'center',
                border: '1px solid rgba(239, 68, 68, 0.2)'
              }}>
                {error}
              </div>
            )}

            <div className="form-group mb-4">
              <label className="form-label">Email Address</label>
              <input
                required
                type="email"
                className="form-input"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="admin@gulkis.com"
              />
            </div>

            <div className="form-group mb-2">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <label className="form-label" style={{ margin: 0 }}>Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotModal(true);
                    setResetEmail(email);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#3b82f6',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    padding: 0
                  }}
                >
                  Forgot password?
                </button>
              </div>
              <input
                required
                type="password"
                className="form-input"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter password"
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
              style={{ width: '100%', padding: '0.75rem', fontSize: '1rem', marginTop: '1.5rem' }}
            >
              {isSubmitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
