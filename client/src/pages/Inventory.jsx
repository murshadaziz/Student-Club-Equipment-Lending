import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import ItemFilters from '../components/ItemFilters.jsx';
import ItemCard from '../components/ItemCard.jsx';
import ReportForm from '../components/ReportForm.jsx';
import Loading from '../components/Loading.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorState from '../components/ErrorState.jsx';

export default function Inventory({ onToast }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [filters, setFilters] = useState({ q: '', condition: '', status: '' });
  const [items, setItems] = useState([]);
  const [allItems, setAllItems] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [counts, setCounts] = useState({ shown: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [reportItem, setReportItem] = useState(null);
  const [reportErrors, setReportErrors] = useState({});
  const [reportErrorMsg, setReportErrorMsg] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const reqSeq = useRef(0);

  const fetchInventory = useCallback(async (f) => {
    const seq = ++reqSeq.current;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (f.q.trim()) params.set('q', f.q.trim());
      if (f.condition) params.set('condition', f.condition);
      if (f.status) params.set('status', f.status);
      const qs = params.toString();
      const data = await apiRequest(`/api/items${qs ? `?${qs}` : ''}`);
      if (seq !== reqSeq.current) return;
      setItems(data.items);
      setCounts({ shown: data.shown, total: data.total });
      if (!qs) {
        setAllItems(data.items);
      }
    } catch (err) {
      if (seq !== reqSeq.current) return;
      setError(err.message);
    } finally {
      if (seq === reqSeq.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchInventory(filters);
    }, 200);
    return () => clearTimeout(timer);
  }, [filters, fetchInventory]);

  function handleFilterChange(patch) {
    setFilters((prev) => ({ ...prev, ...patch }));
  }

  function handleClear() {
    setFilters({ q: '', condition: '', status: '' });
  }

  function handleReserve(item) {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    navigate(`/reservations?itemId=${encodeURIComponent(item.id)}`);
  }

  async function handleOpenReport(item) {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setReportErrors({});
    setReportErrorMsg('');
    setReportItem(item);
    try {
      const [itemsData, resData] = await Promise.all([
        allItems.length > 0 ? Promise.resolve({ items: allItems }) : apiRequest('/api/items'),
        apiRequest('/api/reservations'),
      ]);
      if (allItems.length === 0) setAllItems(itemsData.items);
      setReservations(resData.reservations || []);
    } catch {
      // Optional reservation linking can fail silently
    }
  }

  async function handleReportSubmit(payload) {
    setSubmittingReport(true);
    setReportErrors({});
    setReportErrorMsg('');
    try {
      await apiRequest('/api/reports', { method: 'POST', body: payload });
      setReportItem(null);
      if (onToast) {
        onToast({
          kind: 'ok',
          message: payload.severity === 'major'
            ? 'Major damage report filed. Item marked as Needs repair.'
            : 'Damage report submitted.',
        });
      }
      fetchInventory(filters);
      return true;
    } catch (err) {
      if (err.status === 422) setReportErrors(err.fields || {});
      setReportErrorMsg(err.message);
      return false;
    } finally {
      setSubmittingReport(false);
    }
  }

  return (
    <section aria-labelledby="h-inventory">
      <div className="section-head">
        <h2 id="h-inventory">Inventory</h2>
        {!loading && !error && (
          <p className="muted" style={{ margin: 0 }} aria-live="polite">
            {counts.shown} of {counts.total} items shown
          </p>
        )}
      </div>

      <ItemFilters
        q={filters.q}
        condition={filters.condition}
        status={filters.status}
        onChange={handleFilterChange}
        onClear={handleClear}
      />

      {loading && <Loading message="Loading equipment…" />}
      {!loading && error && (
        <ErrorState message={error} onRetry={() => fetchInventory(filters)} />
      )}
      {!loading && !error && items.length === 0 && (
        <EmptyState message='No equipment matches these filters. Clear the search or pick "All".' />
      )}
      {!loading && !error && items.length > 0 && (
        <ul className="cards">
          {items.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              onReserve={isAuthenticated ? handleReserve : null}
              onReport={isAuthenticated ? handleOpenReport : null}
            />
          ))}
        </ul>
      )}

      {!isAuthenticated && !loading && !error && (
        <p className="muted" style={{ marginTop: '1rem' }}>
          Log in to reserve equipment or report damage.
        </p>
      )}

      {reportItem && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="report-modal-title">
          <div className="modal">
            <div className="modal-head">
              <h2 id="report-modal-title">Report a problem</h2>
              <button
                type="button"
                className="ghost sm"
                onClick={() => setReportItem(null)}
              >
                Close
              </button>
            </div>
            <ReportForm
              items={allItems.length > 0 ? allItems : items}
              reservations={reservations}
              initialItemId={reportItem.id}
              onSubmit={handleReportSubmit}
              onCancel={() => setReportItem(null)}
              serverErrors={reportErrors}
              errorMessage={reportErrorMsg}
              submitting={submittingReport}
            />
          </div>
        </div>
      )}
    </section>
  );
}
