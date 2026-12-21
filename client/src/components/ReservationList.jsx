import StatusBadge from './StatusBadge.jsx';

export default function ReservationList({
  reservations,
  isManager,
  onEdit,
  onCancel,
  onDecision,
  onOpenReturn,
}) {
  return (
    <ul className="requests">
      {reservations.map((r) => (
        <li key={r.id} className={`request${r.mine ? ' mine' : ''}`}>
          <div>
            <strong>{r.itemName}</strong>
            <p>
              {r.borrowerName} ({r.studentId}), {r.startDate} to {r.endDate}
            </p>
            <p className="muted">{r.purpose}</p>
            {r.returnChecklist && (
              <p className="muted">
                Returned in condition: <strong>{r.returnChecklist.conditionAfter}</strong>
              </p>
            )}
          </div>
          <div className="actions">
            <StatusBadge status={r.status} />
            {r.status === 'pending' && r.mine && onEdit && (
              <button
                type="button"
                className="sm"
                aria-label={`Edit your reservation for ${r.itemName}`}
                onClick={() => onEdit(r)}
              >
                Edit
              </button>
            )}
            {r.status === 'pending' && r.mine && onCancel && (
              <button
                type="button"
                className="ghost sm"
                aria-label={`Cancel your reservation for ${r.itemName}`}
                onClick={() => onCancel(r)}
              >
                Cancel request
              </button>
            )}
            {r.status === 'pending' && isManager && onDecision && (
              <>
                <button
                  type="button"
                  className="sm"
                  aria-label={`Approve ${r.itemName} for ${r.borrowerName}`}
                  onClick={() => onDecision(r.id, 'approved')}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="ghost sm"
                  aria-label={`Reject ${r.itemName} for ${r.borrowerName}`}
                  onClick={() => onDecision(r.id, 'rejected')}
                >
                  Reject
                </button>
              </>
            )}
            {r.status === 'approved' && isManager && onOpenReturn && (
              <button
                type="button"
                className="sm"
                aria-label={`Check in ${r.itemName} from ${r.borrowerName}`}
                onClick={() => onOpenReturn(r)}
              >
                Return item
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
