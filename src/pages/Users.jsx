import { useState, useEffect } from 'react';
import { Shield, ShieldAlert, Trash2, Plus, Mail } from 'lucide-react';

export default function Users() {
  const [users, setUsers] = useState([]);
  const [fetchError, setFetchError] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('viewer');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    setIsLoading(true);
    setFetchError('');
    try {
      const res = await fetch('/api/users');
      const data = await res.json();
      if (!res.ok) {
        setFetchError(data.error || 'Failed to load users');
        setUsers([]);
      } else if (!Array.isArray(data)) {
        setFetchError('Unexpected response from server. The "email" column may not exist yet in your database — run the migration SQL in Supabase.');
        setUsers([]);
      } else {
        setUsers(data);
      }
    } catch (err) {
      console.error(err);
      setFetchError('Could not connect to server. Is it running?');
      setUsers([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this user?')) return;
    try {
      await fetch(`/api/users/${id}`, { method: 'DELETE' });
      fetchUsers();
    } catch (err) {
      console.error(err);
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newEmail, password: newPassword, role: newRole })
      });
      const data = await res.json();
      if (res.ok) {
        setShowAddModal(false);
        setNewEmail('');
        setNewPassword('');
        setNewRole('viewer');
        setError('');
        fetchUsers();
      } else {
        setError(data.error || 'Failed to add user');
      }
    } catch (err) {
      setError('Failed to add user');
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1>User Management</h1>
          <p>Manage system access and roles</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
          <Plus size={18} /> Add User
        </button>
      </div>

      {fetchError && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.1)',
          color: '#ef4444',
          border: '1px solid rgba(239, 68, 68, 0.25)',
          borderRadius: 'var(--radius-md)',
          padding: '1rem 1.25rem',
          marginBottom: '1.5rem',
          fontSize: '0.9rem',
          lineHeight: '1.6'
        }}>
          <strong>⚠ Could not load users:</strong> {fetchError}
          {fetchError.includes('migration') && (
            <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: 'rgba(0,0,0,0.15)', borderRadius: 'var(--radius-sm)', fontFamily: 'monospace', fontSize: '0.8rem', whiteSpace: 'pre-wrap' }}>
{`-- Run this in Supabase SQL Editor:
ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_expiry TEXT;
UPDATE users SET email = username || '@gulkis.com' WHERE email IS NULL;`}
            </div>
          )}
        </div>
      )}

      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>User ID</th>
              <th>Email</th>
              <th>Role</th>
              <th style={{ width: '100px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map(user => (
              <tr key={user.id}>
                <td><span className="text-secondary" style={{ fontSize: '0.75rem' }}>{user.id}</span></td>
                <td>
                  <div className="flex items-center gap-2">
                    <Mail size={16} className="text-secondary" />
                    <span style={{ fontWeight: 500 }}>{user.email || 'N/A'}</span>
                  </div>
                </td>
                <td>
                  {user.role === 'admin' ? (
                    <span className="badge badge-partial flex items-center gap-1" style={{ width: 'fit-content' }}>
                      <ShieldAlert size={12} /> Admin
                    </span>
                  ) : (
                    <span className="badge badge-pos flex items-center gap-1" style={{ width: 'fit-content' }}>
                      <Shield size={12} /> Viewer
                    </span>
                  )}
                </td>
                <td>
                  {user.email !== 'admin@gulkis.com' && (
                    <button className="btn btn-danger" style={{ padding: '0.35rem 0.5rem' }} onClick={() => handleDelete(user.id)} title="Delete user">
                      <Trash2 size={16} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {isLoading && (
              <tr>
                <td colSpan="4" style={{ textAlign: 'center', padding: '2rem' }} className="text-secondary">
                  Loading users...
                </td>
              </tr>
            )}
            {!isLoading && !fetchError && users.length === 0 && (
              <tr>
                <td colSpan="4" style={{ textAlign: 'center', padding: '2rem' }} className="text-secondary">
                  No users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showAddModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
          <div className="card animate-fade-in" style={{ width: '100%', maxWidth: '400px', margin: '1rem' }}>
            <h2 style={{ marginBottom: '1.5rem' }}>Add New User</h2>
            <form onSubmit={handleAdd}>
              {error && (
                <div style={{ color: '#ef4444', fontSize: '0.875rem', marginBottom: '1rem', background: 'rgba(239, 68, 68, 0.1)', padding: '0.75rem', borderRadius: 'var(--radius-sm)' }}>
                  {error}
                </div>
              )}
              <div className="form-group mb-4">
                <label className="form-label">Email Address</label>
                <input required type="email" placeholder="user@gulkis.com" className="form-input" value={newEmail} onChange={e => setNewEmail(e.target.value)} />
              </div>
              <div className="form-group mb-4">
                <label className="form-label">Password</label>
                <input required type="password" placeholder="Enter password" className="form-input" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
              </div>
              <div className="form-group mb-6">
                <label className="form-label">Role</label>
                <select className="form-select" value={newRole} onChange={e => setNewRole(e.target.value)}>
                  <option value="viewer">Viewer (Read Only)</option>
                  <option value="admin">Admin (Full Access)</option>
                </select>
              </div>
              <div className="flex gap-2" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create User</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
