import StatusBadge from './StatusBadge.jsx';

export default function ItemCard({ item, onReserve, onReport }) {
  const condClass = 'cond-' + item.condition.replace(/\s+/g, '-').toLowerCase();
  const canReserve = item.condition !== 'Needs repair';

  return (
    <li className={`card ${condClass}`}>
      <div>
        <h3>{item.name}</h3>
        <p className="muted">{item.category}</p>
        <p>Condition: {item.condition}</p>
        <StatusBadge status={item.status} />
      </div>
      {(onReserve || onReport) && (
        <div className="card-actions">
          {onReserve && canReserve && (
            <button
              type="button"
              className="sm"
              onClick={() => onReserve(item)}
              aria-label={`Reserve ${item.name}`}
            >
              Reserve
            </button>
          )}
          {onReport && (
            <button
              type="button"
              className="ghost sm"
              onClick={() => onReport(item)}
              aria-label={`Report a problem with ${item.name}`}
            >
              Report a problem
            </button>
          )}
        </div>
      )}
    </li>
  );
}
