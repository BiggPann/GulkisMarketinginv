import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, ArrowLeft, CheckCircle2, KeyRound } from 'lucide-react';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessInfo(null);
    setLoading(true);

    try {
      const response = await fetch('/api/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSuccessInfo(data);
      } else {
        setError(data.error || 'Failed to send password reset email. Please try again.');
      }
    } catch (err) {
      setError('Unable to reach the server. Please check your network connection.');
    } finally {
      setLoading(false);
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
        
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: 'rgba(0, 132, 200, 0.1)',
            color: 'var(--primary-color)',
            marginBottom: '1rem'
          }}>
            <KeyRound size={28} />
          </div>
          <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.65rem' }}>Reset Password</h1>
          <p className="text-secondary" style={{ margin: 0, fontSize: '0.9rem' }}>
            Enter your email address to receive instructions to reset your password.
          </p>
        </div>

        {successInfo ? (
          <div style={{ textAlign: 'left' }}>
            <div style={{
              background: 'rgba(16, 185, 129, 0.1)',
              color: '#10b981',
              padding: '1rem',
              borderRadius: 'var(--radius-md)',
              marginBottom: '1.5rem',
              border: '1px solid rgba(16, 185, 129, 0.2)',
              fontSize: '0.9rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                <CheckCircle2 size={18} /> Password Reset Link Sent
              </div>
              <div>An email with password reset instructions has been sent to <strong>{successInfo.email}</strong>.</div>
            </div>

            {/* Test helper notice for quick preview execution */}
            {successInfo.resetLink && (
              <div style={{
                background: 'var(--surface-color-hover)',
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                marginBottom: '1.5rem',
                border: '1px dashed var(--border-color)',
                fontSize: '0.85rem'
              }}>
                <div style={{ fontWeight: 600, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
                  📧 Simulated Email Preview:
                </div>
                <div style={{ color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                  Click the link below to open the password reset page directly:
                </div>
                <button
                  type="button"
                  onClick={() => navigate(successInfo.resetLink)}
                  className="btn btn-primary"
                  style={{ width: '100%', fontSize: '0.875rem', padding: '0.5rem 1rem' }}
                >
                  Proceed to Reset Password
                </button>
              </div>
            )}

            <Link
              to="/login"
              className="btn btn-secondary"
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0.75rem',
                textDecoration: 'none',
                boxSizing: 'border-box'
              }}
            >
              <ArrowLeft size={16} /> Back to Sign In
            </Link>
          </div>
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

            <div className="form-group mb-6">
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Mail size={14} /> E-mail Address
              </label>
              <input 
                required 
                type="email" 
                className="form-input" 
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ width: '100%', padding: '0.75rem', fontSize: '1rem', marginBottom: '1rem' }}
            >
              {loading ? 'Sending Email...' : 'Send Reset Link'}
            </button>

            <Link
              to="/login"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.35rem',
                color: 'var(--text-secondary)',
                fontSize: '0.875rem',
                textDecoration: 'none',
                marginTop: '1rem'
              }}
            >
              <ArrowLeft size={14} /> Back to Sign In
            </Link>
          </form>
        )}

      </div>
    </div>
  );
}
