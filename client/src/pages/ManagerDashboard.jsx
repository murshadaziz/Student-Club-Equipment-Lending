import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import Loading from '../components/Loading.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorState from '../components/ErrorState.jsx';

export default function ManagerDashboard() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/summary');
      setSummary(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  if (loading) {
    return (
      <section>
        <h2>Manager Dashboard</h2>
        <Loading message="Loading summary…" />
      </section>
    );
  }

  if (error) {
    return (
      <section>
        <h2>Manager Dashboard</h2>
        <ErrorState message={error} onRetry={loadSummary} />
      </section>
    );
  }

  return (
    <section aria-labelledby="h-dashboard">
      <div className="section-head">
        <h2 id="h-dashboard">Manager Dashboard</h2>
        <div className="actions">
          <Link to="/reservations" className="btn-link sm">Manage reservations</Link>
          <Link to="/reports" className="btn-link ghost sm">View reports</Link>
        </div>
      </div>

      <h3 style={{ marginTop: '.75rem' }}>Items by status</h3>
      <div className="stat-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="stat-card ok">
          <div className="stat-label">Available</div>
          <div className="stat-value">{summary.itemsByStatus.Available}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Reserved</div>
          <div className="stat-value">{summary.itemsByStatus.Reserved}</div>
        </div>
        <div className="stat-card info">
          <div className="stat-label">In use</div>
          <div className="stat-value">{summary.itemsByStatus['In use']}</div>
        </div>
        <div className="stat-card warn">
          <div className="stat-label">Under repair</div>
          <div className="stat-value">{summary.itemsByStatus['Under repair']}</div>
        </div>
      </div>

      <h3>Reservations &amp; reports</h3>
      <div className="stat-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="stat-card">
          <div className="stat-label">Pending requests</div>
          <div className="stat-value">{summary.reservationsByStatus.pending}</div>
        </div>
        <div className="stat-card ok">
          <div className="stat-label">Approved bookings</div>
          <div className="stat-value">{summary.reservationsByStatus.approved}</div>
        </div>
        <div className="stat-card info">
          <div className="stat-label">Returned</div>
          <div className="stat-value">{summary.reservationsByStatus.returned}</div>
        </div>
        <div className="stat-card warn">
          <div className="stat-label">Open damage reports</div>
          <div className="stat-value">{summary.openDamageReports}</div>
          <div className="muted">{summary.openMajorReports} major</div>
        </div>
      </div>

      <h3>Top 3 most-borrowed items</h3>
      {summary.topBorrowedItems.length === 0 ? (
        <EmptyState message="No approved or returned bookings yet." />
      ) : (
        <ul className="top-list">
          {summary.topBorrowedItems.map((item, idx) => (
            <li key={item.itemId}>
              <span>
                <strong>#{idx + 1} {item.name}</strong>{' '}
                <span className="muted">({item.category})</span>
              </span>
              <span className="badge">
                {item.borrowCount} {item.borrowCount === 1 ? 'booking' : 'bookings'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
