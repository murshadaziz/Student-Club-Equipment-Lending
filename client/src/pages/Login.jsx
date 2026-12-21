import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login({ onToast }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state && location.state.from && location.state.from.pathname) || '/';

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setErrorMsg('');
    try {
      const user = await login(email.trim(), password);
      if (onToast) onToast({ kind: 'ok', message: `Welcome back, ${user.name}.` });
      navigate(user.role === 'manager' && from === '/' ? '/dashboard' : from, { replace: true });
    } catch (err) {
      if (err.status === 422) setFieldErrors(err.fields || {});
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-panel" aria-labelledby="h-login">
      <h2 id="h-login">Log in</h2>
      <p className="muted">
        Log in to reserve equipment or file damage reports. Managers can also approve requests and check items back in.
      </p>
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="l-email">Email</label>
          <input
            type="email"
            id="l-email"
            name="email"
            autoComplete="username"
            placeholder="manager@club.test"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            aria-invalid={fieldErrors.email ? 'true' : undefined}
            aria-describedby="l-email-err"
          />
          <p className="field-error" id="l-email-err">{fieldErrors.email || ''}</p>
        </div>
        <div className="field">
          <label htmlFor="l-password">Password</label>
          <input
            type="password"
            id="l-password"
            name="password"
            autoComplete="current-password"
            placeholder="clubgear"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            aria-invalid={fieldErrors.password ? 'true' : undefined}
            aria-describedby="l-password-err"
          />
          <p className="field-error" id="l-password-err">{fieldErrors.password || ''}</p>
        </div>
        <button type="submit" disabled={submitting}>
          {submitting ? 'Logging in…' : 'Log in'}
        </button>
        {errorMsg && <p className="msg err" role="alert" aria-live="polite">{errorMsg}</p>}
      </form>
      <p className="muted" style={{ marginTop: '1rem' }}>
        New club member? <Link to="/register">Create an account</Link>.
      </p>
    </section>
  );
}
