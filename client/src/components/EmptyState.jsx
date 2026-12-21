export default function EmptyState({ message }) {
  return (
    <div className="state empty" role="status" aria-live="polite">
      <p style={{ margin: 0 }}>{message}</p>
    </div>
  );
}
