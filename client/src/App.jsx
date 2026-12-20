import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Toast from './components/Toast.jsx';
import Inventory from './pages/Inventory.jsx';
import MyReservations from './pages/MyReservations.jsx';
import Reports from './pages/Reports.jsx';
import ManagerDashboard from './pages/ManagerDashboard.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import NotFound from './pages/NotFound.jsx';

function AppShell() {
  const { user, isAuthenticated, isManager, logout } = useAuth();
  const navigate = useNavigate();

  const [theme, setTheme] = useState(() => {
    try {
      return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [toast, setToast] = useState(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const showToast = useCallback((t) => setToast(t), []);
  const dismissToast = useCallback(() => setToast(null), []);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      localStorage.setItem('clubGear.theme', next);
    } catch {
      // Storage blocked
    }
  }

  async function handleLogout() {
    try {
      await logout();
      showToast({ kind: 'ok', message: 'Logged out.' });
      navigate('/');
    } catch (err) {
      showToast({ kind: 'err', message: err.message });
    }
  }

  return (
    <div className="app-shell">
      <a className="skip" href="#main">Skip to content</a>

      <header className="site-header">
        <div className="topline">
          <h1>
            <Link to="/">Club Gear Room</Link>
          </h1>
          <div className="userbar">
            {user && (
              <span className="user-label">
                {user.name} ({user.role})
              </span>
            )}
            {user && (
              <button type="button" className="ghost" onClick={handleLogout}>
                Log out
              </button>
            )}
            <button
              type="button"
              className="ghost"
              aria-pressed={theme === 'dark'}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
          </div>
        </div>
        <p>Lend, track and check back in the equipment your student club shares.</p>
        <nav aria-label="Main navigation">
          <ul>
            <li>
              <NavLink to="/" end>Inventory</NavLink>
            </li>
            {isAuthenticated && (
              <>
                <li>
                  <NavLink to="/reservations">Reservations</NavLink>
                </li>
                <li>
                  <NavLink to="/reports">Reports</NavLink>
                </li>
              </>
            )}
            {isManager && (
              <li>
                <NavLink to="/dashboard">Dashboard</NavLink>
              </li>
            )}
            {!isAuthenticated && (
              <>
                <li>
                  <NavLink to="/login">Log in</NavLink>
                </li>
                <li>
                  <NavLink to="/register">Register</NavLink>
                </li>
              </>
            )}
          </ul>
        </nav>
      </header>

      <main id="main">
        <Routes>
          <Route path="/" element={<Inventory onToast={showToast} />} />
          <Route
            path="/reservations"
            element={
              <ProtectedRoute>
                <MyReservations onToast={showToast} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute>
                <Reports onToast={showToast} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute role="manager">
                <ManagerDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<Login onToast={showToast} />} />
          <Route path="/register" element={<Register onToast={showToast} />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>

      <footer>
        <p>Idea #22, Student Club Equipment Lending. React + Express + MongoDB.</p>
      </footer>

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </BrowserRouter>
  );
}
