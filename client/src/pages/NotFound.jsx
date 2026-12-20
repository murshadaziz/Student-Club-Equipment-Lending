import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <section className="auth-panel" style={{ textAlign: 'center' }}>
      <h2>404 — Page not found</h2>
      <p className="muted">The page you are looking for does not exist.</p>
      <Link to="/" className="btn-link" style={{ marginTop: '.5rem' }}>
        Back to Inventory
      </Link>
    </section>
  );
}
