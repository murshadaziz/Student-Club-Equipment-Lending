import { useEffect, useState } from 'react';

export default function ReportForm({
  items = [],
  reservations = [],
  initialItemId = '',
  onSubmit,
  onCancel,
  serverErrors = {},
  errorMessage = '',
  submitting = false,
}) {
  const [itemId, setItemId] = useState(initialItemId);
  const [reservationId, setReservationId] = useState('');
  const [severity, setSeverity] = useState('minor');
  const [description, setDescription] = useState('');

  useEffect(() => {
    setItemId(initialItemId || '');
    setReservationId('');
  }, [initialItemId]);

  const linkableReservations = reservations.filter(
    (r) => r.mine && ['approved', 'returned'].includes(r.status) && (!itemId || r.itemId === itemId)
  );

  async function handleSubmit(e) {
    e.preventDefault();
    const ok = await onSubmit({
      itemId,
      reservationId: reservationId || undefined,
      severity,
      description: description.trim(),
    });
    if (ok) {
      setReservationId('');
      setSeverity('minor');
      setDescription('');
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="field">
        <label htmlFor="rep-item">Item</label>
        <select
          id="rep-item"
          value={itemId}
          onChange={(e) => {
            setItemId(e.target.value);
            setReservationId('');
          }}
          required
          aria-invalid={serverErrors.itemId ? 'true' : undefined}
          aria-describedby="rep-item-err"
        >
          <option value="">Choose an item</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} ({item.condition})
            </option>
          ))}
        </select>
        <p className="field-error" id="rep-item-err">{serverErrors.itemId || ''}</p>
      </div>

      {linkableReservations.length > 0 && (
        <div className="field">
          <label htmlFor="rep-res">Related reservation (optional)</label>
          <select
            id="rep-res"
            value={reservationId}
            onChange={(e) => setReservationId(e.target.value)}
            aria-invalid={serverErrors.reservationId ? 'true' : undefined}
            aria-describedby="rep-res-err"
          >
            <option value="">None</option>
            {linkableReservations.map((r) => (
              <option key={r.id} value={r.id}>
                {r.itemName} ({r.startDate} to {r.endDate} — {r.status})
              </option>
            ))}
          </select>
          <p className="field-error" id="rep-res-err">{serverErrors.reservationId || ''}</p>
        </div>
      )}

      <div className="field">
        <label htmlFor="rep-sev">Severity</label>
        <select
          id="rep-sev"
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          required
          aria-invalid={serverErrors.severity ? 'true' : undefined}
          aria-describedby="rep-sev-err"
        >
          <option value="minor">Minor (still usable)</option>
          <option value="major">Major (automatically marks item as Needs repair)</option>
        </select>
        <p className="field-error" id="rep-sev-err">{serverErrors.severity || ''}</p>
      </div>

      <div className="field">
        <label htmlFor="rep-desc">Problem description</label>
        <textarea
          id="rep-desc"
          rows={3}
          minLength={10}
          maxLength={500}
          placeholder="Describe what happened or what needs maintenance (10–500 characters)."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          aria-invalid={serverErrors.description ? 'true' : undefined}
          aria-describedby="rep-desc-err"
        />
        <p className="field-error" id="rep-desc-err">{serverErrors.description || ''}</p>
      </div>

      {errorMessage && (
        <p className="msg err" role="alert">
          {errorMessage}
        </p>
      )}

      <div className="actions">
        <button type="submit" disabled={submitting}>
          Submit report
        </button>
        {onCancel && (
          <button type="button" className="ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
