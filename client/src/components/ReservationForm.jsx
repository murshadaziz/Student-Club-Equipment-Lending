import { useEffect, useState } from 'react';

function todayLocal() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export default function ReservationForm({
  items = [],
  initialItemId = '',
  editing = null,
  onSubmit,
  onCancelEdit,
  serverErrors = {},
  message = null,
  submitting = false,
}) {
  const [itemId, setItemId] = useState(initialItemId);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [purpose, setPurpose] = useState('');

  useEffect(() => {
    if (editing) {
      setItemId(editing.itemId || '');
      setStartDate(editing.startDate || '');
      setEndDate(editing.endDate || '');
      setPurpose(editing.purpose || '');
    } else {
      setItemId(initialItemId || '');
      setStartDate('');
      setEndDate('');
      setPurpose('');
    }
  }, [editing, initialItemId]);

  const usableItems = items.filter((i) => i.condition !== 'Needs repair');
  const today = todayLocal();

  async function handleSubmit(e) {
    e.preventDefault();
    const ok = await onSubmit({
      itemId,
      startDate,
      endDate,
      purpose: purpose.trim(),
    });
    if (ok && !editing) {
      setItemId('');
      setStartDate('');
      setEndDate('');
      setPurpose('');
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate={false}>
      {editing && (
        <p className="edit-banner">
          Editing your reservation. Save your changes or cancel the edit.
        </p>
      )}
      <div className="field">
        <label htmlFor="r-item">Item</label>
        <select
          id="r-item"
          name="itemId"
          value={itemId}
          onChange={(e) => setItemId(e.target.value)}
          required
          aria-invalid={serverErrors.itemId ? 'true' : undefined}
          aria-describedby="r-item-err"
        >
          <option value="">Choose an item</option>
          {usableItems.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <p className="field-error" id="r-item-err">{serverErrors.itemId || ''}</p>
      </div>

      <div className="row">
        <div className="field">
          <label htmlFor="r-start">From</label>
          <input
            type="date"
            id="r-start"
            name="startDate"
            min={today}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
            aria-invalid={serverErrors.startDate ? 'true' : undefined}
            aria-describedby="r-start-err"
          />
          <p className="field-error" id="r-start-err">{serverErrors.startDate || ''}</p>
        </div>
        <div className="field">
          <label htmlFor="r-end">To</label>
          <input
            type="date"
            id="r-end"
            name="endDate"
            min={startDate || today}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
            aria-invalid={serverErrors.endDate ? 'true' : undefined}
            aria-describedby="r-end-err"
          />
          <p className="field-error" id="r-end-err">{serverErrors.endDate || ''}</p>
        </div>
      </div>

      <div className="field">
        <label htmlFor="r-purpose">Purpose</label>
        <textarea
          id="r-purpose"
          name="purpose"
          rows={2}
          minLength={5}
          maxLength={200}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          required
          aria-invalid={serverErrors.purpose ? 'true' : undefined}
          aria-describedby="r-purpose-err"
        />
        <p className="field-error" id="r-purpose-err">{serverErrors.purpose || ''}</p>
      </div>

      <div className="actions">
        <button type="submit" disabled={submitting}>
          {editing ? 'Save changes' : 'Request reservation'}
        </button>
        {editing && onCancelEdit && (
          <button type="button" className="ghost" onClick={onCancelEdit}>
            Cancel edit
          </button>
        )}
      </div>

      {message && (
        <p className={`msg ${message.ok ? 'ok' : 'err'}`} role="status" aria-live="polite">
          {message.text}
        </p>
      )}
    </form>
  );
}
