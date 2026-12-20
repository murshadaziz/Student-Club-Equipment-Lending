import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import ReportForm from '../components/ReportForm.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import Loading from '../components/Loading.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorState from '../components/ErrorState.jsx';

export default function Reports({ onToast }) {
  const { isManager } = useAuth();
  const [reports, setReports] = useState([]);
  const [items, setItems] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [formErrorMsg, setFormErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [resolvingId, setResolvingId] = useState(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [conditionAfter, setConditionAfter] = useState('Good');
  const [resolveError, setResolveError] = useState('');
  const [resolving, setResolving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (severityFilter) params.set('severity', severityFilter);
      const qs = params.toString();

      const [repData, itemsData, resData] = await Promise.all([
        apiRequest(`/api/reports${qs ? `?${qs}` : ''}`),
        apiRequest('/api/items'),
        apiRequest('/api/reservations'),
      ]);
      setReports(repData.reports);
      setItems(itemsData.items);
      setReservations(resData.reservations);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateReport(payload) {
    setSubmitting(true);
    setFormErrors({});
    setFormErrorMsg('');
    try {
      await apiRequest('/api/reports', { method: 'POST', body: payload });
      setShowForm(false);
      if (onToast) {
        onToast({
          kind: 'ok',
          message: payload.severity === 'major'
            ? 'Major report filed. Item condition set to Needs repair.'
            : 'Damage report submitted.',
        });
      }
      await loadData();
      return true;
    } catch (err) {
      if (err.status === 422) setFormErrors(err.fields || {});
      setFormErrorMsg(err.message);
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResolve(e, report) {
    e.preventDefault();
    setResolving(true);
    setResolveError('');
    try {
      const body = { resolutionNote: resolutionNote.trim() };
      if (report.severity === 'major') {
        body.conditionAfter = conditionAfter;
      }
      const data = await apiRequest(`/api/reports/${report.id}/resolve`, {
        method: 'PATCH',
        body,
      });
      setResolvingId(null);
      setResolutionNote('');
      if (onToast) {
        onToast({
          kind: 'ok',
          message: data.itemUpdated
            ? `Report resolved. Item condition set to ${data.itemCondition}.`
            : 'Report resolved.',
        });
      }
      await loadData();
    } catch (err) {
      setResolveError(err.message);
    } finally {
      setResolving(false);
    }
  }

  return (
    <section aria-labelledby="h-reports">
      <div className="section-head">
        <h2 id="h-reports">Damage &amp; maintenance reports</h2>
        <button
          type="button"
          className={showForm ? 'ghost sm' : 'sm'}
          onClick={() => {
            setShowForm((prev) => !prev);
            setFormErrors({});
            setFormErrorMsg('');
          }}
        >
          {showForm ? 'Hide form' : 'Report a problem'}
        </button>
      </div>

      {showForm && (
        <div className="panel" style={{ marginBottom: '1rem' }}>
          <h3>File a damage report</h3>
          <ReportForm
            items={items}
            reservations={reservations}
            onSubmit={handleCreateReport}
            onCancel={() => setShowForm(false)}
            serverErrors={formErrors}
            errorMessage={formErrorMsg}
            submitting={submitting}
          />
        </div>
      )}

      <div className="row" style={{ marginBottom: '.75rem' }}>
        <div className="field">
          <label htmlFor="rep-f-status">Status</label>
          <select
            id="rep-f-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All</option>
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="rep-f-severity">Severity</label>
          <select
            id="rep-f-severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
          >
            <option value="">All</option>
            <option value="minor">Minor</option>
            <option value="major">Major</option>
          </select>
        </div>
      </div>

      {loading && <Loading message="Loading damage reports…" />}
      {!loading && error && <ErrorState message={error} onRetry={loadData} />}
      {!loading && !error && reports.length === 0 && (
        <EmptyState message="No damage reports match the current filters." />
      )}
      {!loading && !error && reports.length > 0 && (
        <ul className="requests">
          {reports.map((report) => (
            <li key={report.id} className={`request sev-${report.severity}`}>
              <div style={{ width: '100%' }}>
                <div className="meta-row">
                  <strong>{report.itemName}</strong>
                  <StatusBadge status={report.severity} />
                  <StatusBadge status={report.status} />
                </div>
                <p>{report.description}</p>
                <p className="muted">
                  Reported by {report.reporterName} ({report.reporterStudentId})
                  {report.itemCondition ? ` · Current item condition: ${report.itemCondition}` : ''}
                </p>
                {report.status === 'resolved' && (
                  <p className="muted">
                    Resolved by {report.resolvedByName || 'Manager'}
                    {report.resolutionNote ? `: "${report.resolutionNote}"` : ''}
                  </p>
                )}

                {isManager && report.status === 'open' && resolvingId !== report.id && (
                  <div className="actions" style={{ marginTop: '.5rem' }}>
                    <button
                      type="button"
                      className="sm"
                      onClick={() => {
                        setResolvingId(report.id);
                        setResolutionNote('');
                        setConditionAfter('Good');
                        setResolveError('');
                      }}
                    >
                      Resolve report
                    </button>
                  </div>
                )}

                {isManager && report.status === 'open' && resolvingId === report.id && (
                  <form className="resolve-box" onSubmit={(e) => handleResolve(e, report)}>
                    <div className="field">
                      <label htmlFor={`note-${report.id}`}>Resolution note (optional)</label>
                      <input
                        id={`note-${report.id}`}
                        type="text"
                        maxLength={200}
                        placeholder="What was fixed or checked?"
                        value={resolutionNote}
                        onChange={(e) => setResolutionNote(e.target.value)}
                      />
                    </div>
                    {report.severity === 'major' && (
                      <div className="field">
                        <label htmlFor={`cond-${report.id}`}>
                          Item condition after resolution (applied if last open major report)
                        </label>
                        <select
                          id={`cond-${report.id}`}
                          value={conditionAfter}
                          onChange={(e) => setConditionAfter(e.target.value)}
                        >
                          <option value="Good">Good</option>
                          <option value="Fair">Fair</option>
                          <option value="Needs repair">Needs repair</option>
                        </select>
                      </div>
                    )}
                    {resolveError && <p className="msg err" role="alert">{resolveError}</p>}
                    <div className="actions">
                      <button type="submit" className="sm" disabled={resolving}>
                        Confirm resolve
                      </button>
                      <button
                        type="button"
                        className="ghost sm"
                        onClick={() => setResolvingId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
