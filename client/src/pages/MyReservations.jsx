import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import ReservationForm from '../components/ReservationForm.jsx';
import ReservationList from '../components/ReservationList.jsx';
import ReturnChecklistModal from '../components/ReturnChecklistModal.jsx';
import Loading from '../components/Loading.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorState from '../components/ErrorState.jsx';

export default function MyReservations({ onToast }) {
  const { isManager } = useAuth();
  const [searchParams] = useSearchParams();
  const preselectedItemId = searchParams.get('itemId') || '';

  const [items, setItems] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editing, setEditing] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [formMessage, setFormMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [returnTarget, setReturnTarget] = useState(null);
  const [returnErrors, setReturnErrors] = useState({});
  const [returnErrorMsg, setReturnErrorMsg] = useState('');
  const [returning, setReturning] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const [itemsData, resData] = await Promise.all([
        apiRequest('/api/items'),
        apiRequest(`/api/reservations${qs}`),
      ]);
      setItems(itemsData.items);
      setReservations(resData.reservations);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleFormSubmit(payload) {
    setSubmitting(true);
    setFormErrors({});
    setFormMessage({ ok: true, text: editing ? 'Saving changes…' : 'Sending request…' });
    try {
      if (editing) {
        await apiRequest(`/api/reservations/${editing.id}`, {
          method: 'PUT',
          body: payload,
        });
        setEditing(null);
        setFormMessage({ ok: true, text: 'Changes saved.' });
        if (onToast) onToast({ kind: 'ok', message: 'Reservation updated.' });
      } else {
        await apiRequest('/api/reservations', {
          method: 'POST',
          body: payload,
        });
        setFormMessage({ ok: true, text: 'Request sent. A manager can approve it.' });
        if (onToast) onToast({ kind: 'ok', message: 'Reservation requested.' });
      }
      await loadData();
      return true;
    } catch (err) {
      if (err.status === 422) setFormErrors(err.fields || {});
      setFormMessage({ ok: false, text: err.message });
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel(r) {
    if (!window.confirm(`Cancel your reservation for ${r.itemName}?`)) return;
    try {
      await apiRequest(`/api/reservations/${r.id}`, { method: 'DELETE', body: {} });
      if (editing && editing.id === r.id) {
        setEditing(null);
      }
      if (onToast) onToast({ kind: 'ok', message: 'Reservation cancelled.' });
      await loadData();
    } catch (err) {
      if (onToast) onToast({ kind: 'err', message: err.message });
      await loadData();
    }
  }

  async function handleDecision(id, decision) {
    try {
      await apiRequest(`/api/reservations/${id}/decision`, {
        method: 'POST',
        body: { decision },
      });
      if (onToast) onToast({ kind: 'ok', message: `Reservation ${decision}.` });
      await loadData();
    } catch (err) {
      if (onToast) onToast({ kind: 'err', message: err.message });
      await loadData();
    }
  }

  async function handleReturnSubmit(payload) {
    setReturning(true);
    setReturnErrors({});
    setReturnErrorMsg('');
    try {
      await apiRequest(`/api/reservations/${payload.id}/return`, {
        method: 'POST',
        body: {
          condition: payload.condition,
          checklist: payload.checklist,
        },
      });
      setReturnTarget(null);
      if (onToast) {
        onToast({ kind: 'ok', message: `Checked in. Condition set to ${payload.condition}.` });
      }
      await loadData();
    } catch (err) {
      if (err.status === 422) setReturnErrors(err.fields || {});
      setReturnErrorMsg(err.message);
    } finally {
      setReturning(false);
    }
  }

  return (
    <div className="two-col">
      <section className="panel" aria-labelledby="h-reserve">
        <h2 id="h-reserve">{editing ? 'Edit reservation' : 'Reserve equipment'}</h2>
        <ReservationForm
          items={items}
          initialItemId={preselectedItemId}
          editing={editing}
          onSubmit={handleFormSubmit}
          onCancelEdit={() => {
            setEditing(null);
            setFormErrors({});
            setFormMessage(null);
          }}
          serverErrors={formErrors}
          message={formMessage}
          submitting={submitting}
        />
      </section>

      <section className="panel" aria-labelledby="h-reservations">
        <div className="section-head">
          <h2 id="h-reservations">{isManager ? 'All reservations' : 'My reservations'}</h2>
          <div className="field" style={{ flex: '0 0 auto', marginBottom: 0 }}>
            <label htmlFor="res-status-filter" className="skip">Filter by status</label>
            <select
              id="res-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="returned">Returned</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>
        <p className="muted">
          {isManager
            ? 'As a manager you see every reservation and can approve, reject, and check items back in.'
            : 'These are your reservations. You can edit or cancel a request while it is still pending.'}
        </p>

        {loading && <Loading message="Loading reservations…" />}
        {!loading && error && <ErrorState message={error} onRetry={loadData} />}
        {!loading && !error && reservations.length === 0 && (
          <EmptyState
            message={
              isManager
                ? 'No reservations match this filter.'
                : 'You have no reservations yet. Use the form to request equipment.'
            }
          />
        )}
        {!loading && !error && reservations.length > 0 && (
          <ReservationList
            reservations={reservations}
            isManager={isManager}
            onEdit={(r) => {
              setEditing(r);
              setFormErrors({});
              setFormMessage(null);
            }}
            onCancel={handleCancel}
            onDecision={isManager ? handleDecision : null}
            onOpenReturn={
              isManager
                ? (r) => {
                    setReturnErrors({});
                    setReturnErrorMsg('');
                    setReturnTarget(r);
                  }
                : null
            }
          />
        )}
      </section>

      {returnTarget && (
        <ReturnChecklistModal
          reservation={returnTarget}
          onClose={() => setReturnTarget(null)}
          onSubmit={handleReturnSubmit}
          submitting={returning}
          serverErrors={returnErrors}
          errorMessage={returnErrorMsg}
        />
      )}
    </div>
  );
}
