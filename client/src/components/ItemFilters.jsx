export default function ItemFilters({ q, condition, status, onChange, onClear }) {
  const hasFilters = Boolean(q || condition || status);

  return (
    <form
      className="row"
      role="search"
      aria-label="Filter inventory"
      onSubmit={(e) => e.preventDefault()}
    >
      <div className="field">
        <label htmlFor="search">Search by name or category</label>
        <input
          type="search"
          id="search"
          maxLength={60}
          placeholder="e.g. camera"
          value={q}
          onChange={(e) => onChange({ q: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="f-condition">Condition</label>
        <select
          id="f-condition"
          value={condition}
          onChange={(e) => onChange({ condition: e.target.value })}
        >
          <option value="">All</option>
          <option value="Good">Good</option>
          <option value="Fair">Fair</option>
          <option value="Needs repair">Needs repair</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="f-status">Status</label>
        <select
          id="f-status"
          value={status}
          onChange={(e) => onChange({ status: e.target.value })}
        >
          <option value="">All</option>
          <option value="Available">Available</option>
          <option value="Reserved">Reserved</option>
          <option value="In use">In use</option>
          <option value="Under repair">Under repair</option>
        </select>
      </div>
      {hasFilters && (
        <div className="field" style={{ flex: '0 0 auto', justifyContent: 'flex-end' }}>
          <button type="button" className="ghost" onClick={onClear}>
            Clear filters
          </button>
        </div>
      )}
    </form>
  );
}
