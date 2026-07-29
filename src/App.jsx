import { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { LayoutDashboard, Package, CalendarDays, Moon, Sun, LogOut, Users } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import Events from './pages/Events';
import UsersPage from './pages/Users';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import logo from './assets/logo.png';
import './App.css';

function App() {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return localStorage.getItem('isAuthenticated') === 'true';
  });
  const [userRole, setUserRole] = useState(() => {
    return localStorage.getItem('userRole') || '';
  });

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      setIsDarkMode(true);
      document.documentElement.classList.remove('light-theme');
    } else {
      setIsDarkMode(false);
      document.documentElement.classList.add('light-theme');
    }
  }, []);

  const toggleTheme = () => {
    setIsDarkMode(prev => {
      const newMode = !prev;
      if (newMode) {
        document.documentElement.classList.remove('light-theme');
        localStorage.setItem('theme', 'dark');
      } else {
        document.documentElement.classList.add('light-theme');
        localStorage.setItem('theme', 'light');
      }
      return newMode;
    });
  };

  const handleLogin = (user) => {
    setIsAuthenticated(true);
    setUserRole(user.role);
    localStorage.setItem('isAuthenticated', 'true');
    localStorage.setItem('userRole', user.role);
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setUserRole('');
    localStorage.removeItem('isAuthenticated');
    localStorage.removeItem('userRole');
  };

  return (
    <Router>
      <Routes>
        <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <Login onLogin={handleLogin} />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="*" element={
          isAuthenticated ? (
            <div className="app-container">
              <aside className="sidebar">
                <div className="sidebar-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <img src={logo} alt="Gulkis Logo" style={{ height: '45px', width: 'auto' }} />
                  </div>
                  <button onClick={toggleTheme} className="theme-toggle" style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.25rem' }}>
                    {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
                  </button>
                </div>
                <nav className="sidebar-nav">
                  <NavLink to="/" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
                    <LayoutDashboard size={20} />
                    <span>Dashboard</span>
                  </NavLink>
                  <NavLink to="/inventory" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
                    <Package size={20} />
                    <span>Inventory</span>
                  </NavLink>
                  <NavLink to="/events" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
                    <CalendarDays size={20} />
                    <span>Events</span>
                  </NavLink>
                  {userRole === 'admin' && (
                    <NavLink to="/users" className={({ isActive }) => isActive ? 'nav-item active' : 'nav-item'}>
                      <Users size={20} />
                      <span>Users</span>
                    </NavLink>
                  )}
                </nav>
                <div style={{ padding: '1rem', marginTop: 'auto', borderTop: '1px solid var(--border-color)' }}>
                  <button 
                    onClick={handleLogout}
                    className="nav-item" 
                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--accent-perishable)', cursor: 'pointer', padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', borderRadius: 'var(--radius-md)' }}
                  >
                    <LogOut size={20} />
                    <span style={{ fontWeight: 500 }}>Logout</span>
                  </button>
                </div>
              </aside>
              
              <main className="main-content" style={{ marginLeft: window.innerWidth > 767 ? '260px' : '0' }}>
                <div className="mobile-header" style={{ display: window.innerWidth <= 767 ? 'flex' : 'none', justifyContent: 'flex-end', marginBottom: '1rem' }}>
                  <button onClick={toggleTheme} className="theme-toggle" style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.5rem' }}>
                    {isDarkMode ? <Sun size={24} /> : <Moon size={24} />}
                  </button>
                </div>
                <Routes>
                  <Route path="/" element={<Dashboard userRole={userRole} />} />
                  <Route path="/inventory" element={<Inventory userRole={userRole} />} />
                  <Route path="/events" element={<Events userRole={userRole} />} />
                  <Route path="/users" element={userRole === 'admin' ? <UsersPage /> : <Navigate to="/" />} />
                </Routes>
              </main>
              
              <nav className="mobile-nav">
                <NavLink to="/" className={({ isActive }) => isActive ? 'mobile-nav-item active' : 'mobile-nav-item'}>
                  <LayoutDashboard size={20} />
                  <span>Dash</span>
                </NavLink>
                <NavLink to="/inventory" className={({ isActive }) => isActive ? 'mobile-nav-item active' : 'mobile-nav-item'}>
                  <Package size={20} />
                  <span>Items</span>
                </NavLink>
                <NavLink to="/events" className={({ isActive }) => isActive ? 'mobile-nav-item active' : 'mobile-nav-item'}>
                  <CalendarDays size={20} />
                  <span>Events</span>
                </NavLink>
                {userRole === 'admin' && (
                  <NavLink to="/users" className={({ isActive }) => isActive ? 'mobile-nav-item active' : 'mobile-nav-item'}>
                    <Users size={20} />
                    <span>Users</span>
                  </NavLink>
                )}
                <button onClick={handleLogout} className="mobile-nav-item" style={{ background: 'transparent', border: 'none', color: 'var(--accent-perishable)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                  <LogOut size={20} />
                  <span>Logout</span>
                </button>
              </nav>
            </div>
          ) : (
            <Navigate to="/login" replace />
          )
        } />
      </Routes>
    </Router>
  );
}

export default App;
