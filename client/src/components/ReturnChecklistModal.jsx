import { useEffect, useState } from 'react';

const CHECKLIST_LABELS = [
  'All parts and cables are present',
  'Item is clean',
  'Item powers on and works',
  'No visible damage',
];

export default function ReturnChecklistModal({
  reservation,
  onClose,
  onSubmit,
  submitting = false,
  serverErrors = {},
  errorMessage = '',
}) {
  const [checks, setChecks] = useState([false, false, false, false]);
  const [condition, setCondition] = useState('');

  useEffect(() => {
    setChecks([false, false, false, false]);
    setCondition('');
  }, [reservation]);

  if (!reservation) return null;

  function toggle(index) {
    setChecks((prev) => prev.map((val, i) => (i === index ? !val : val)));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    await onSubmit({
      id: reservation.id,
      condition,
      checklist: checks,
    });
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="return-modal-title">
      <div className="modal">
        <div className="modal-head">
          <h2 id="return-modal-title">Return equipment</h2>
          <button type="button" className="ghost sm" onClick={onClose} aria-label="Close modal">
            Close
          </button>
        </div>
        <p className="muted">
          <strong>{reservation.itemName}</strong> — {reservation.borrowerName} ({reservation.startDate} to {reservation.endDate})
        </p>

        <form onSubmit={handleSubmit}>
          <fieldset>
            <legend>Return checklist</legend>
            {CHECKLIST_LABELS.map((label, idx) => (
              <label key={label} className="check">
                <input
                  type="checkbox"
                  checked={checks[idx]}
                  onChange={() => toggle(idx)}
                />
                {label}
              </label>
            ))}
            {serverErrors.checklist && (
              <p className="field-error">{serverErrors.checklist}</p>
            )}
          </fieldset>

          <div className="field">
            <label htmlFor="ret-cond">Condition after return</label>
            <select
              id="ret-cond"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              required
              aria-invalid={serverErrors.condition ? 'true' : undefined}
              aria-describedby="ret-cond-err"
            >
              <option value="">Choose a condition</option>
              <option value="Good">Good</option>
              <option value="Fair">Fair</option>
              <option value="Needs repair">Needs repair</option>
            </select>
            <p className="field-error" id="ret-cond-err">{serverErrors.condition || ''}</p>
          </div>

          {errorMessage && (
            <p className="msg err" role="alert">
              {errorMessage}
            </p>
          )}

          <div className="actions">
            <button type="submit" disabled={submitting}>
              Check item in
            </button>
            <button type="button" className="ghost" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
