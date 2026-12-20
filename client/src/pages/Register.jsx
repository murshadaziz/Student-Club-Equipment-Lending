import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Register({ onToast }) {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setErrorMsg('');
    try {
      const user = await register({
        name: name.trim(),
        email: email.trim(),
        studentId: studentId.trim(),
        password,
      });
      if (onToast) onToast({ kind: 'ok', message: `Account created. Welcome, ${user.name}!` });
      navigate('/', { replace: true });
    } catch (err) {
      if (err.fields) setFieldErrors(err.fields);
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-panel" aria-labelledby="h-register">
      <h2 id="h-register">Create member account</h2>
      <p className="muted">
        Self-registration creates a club member account. Manager accounts are provisioned by the club administrator.
      </p>
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="reg-name">Full name</label>
          <input
            type="text"
            id="reg-name"
            name="name"
            minLength={2}
            maxLength={80}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            aria-invalid={fieldErrors.name ? 'true' : undefined}
            aria-describedby="reg-name-err"
          />
          <p className="field-error" id="reg-name-err">{fieldErrors.name || ''}</p>
        </div>

        <div className="field">
          <label htmlFor="reg-email">Email</label>
          <input
            type="email"
            id="reg-email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            aria-invalid={fieldErrors.email ? 'true' : undefined}
            aria-describedby="reg-email-err"
          />
          <p className="field-error" id="reg-email-err">{fieldErrors.email || ''}</p>
        </div>

        <div className="field">
          <label htmlFor="reg-sid">Student ID (6 digits)</label>
          <input
            type="text"
            id="reg-sid"
            name="studentId"
            inputMode="numeric"
            pattern="\d{6}"
            placeholder="200555"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            required
            aria-invalid={fieldErrors.studentId ? 'true' : undefined}
            aria-describedby="reg-sid-err"
          />
          <p className="field-error" id="reg-sid-err">{fieldErrors.studentId || ''}</p>
        </div>

        <div className="field">
          <label htmlFor="reg-password">Password (min 8 characters)</label>
          <input
            type="password"
            id="reg-password"
            name="password"
            minLength={8}
            maxLength={200}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            aria-invalid={fieldErrors.password ? 'true' : undefined}
            aria-describedby="reg-password-err"
          />
          <p className="field-error" id="reg-password-err">{fieldErrors.password || ''}</p>
        </div>

        <button type="submit" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Register'}
        </button>
        {errorMsg && <p className="msg err" role="alert" aria-live="polite">{errorMsg}</p>}
      </form>
      <p className="muted" style={{ marginTop: '1rem' }}>
        Already have an account? <Link to="/login">Log in</Link>.
      </p>
    </section>
  );
}
