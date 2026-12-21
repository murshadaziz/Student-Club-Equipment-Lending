export default function ErrorState({ message, onRetry }) {
  return (
    <div className="state error" role="alert" aria-live="assertive">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="ghost sm" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
