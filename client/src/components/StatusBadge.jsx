export default function StatusBadge({ status }) {
  const normalized = String(status || '').trim().toLowerCase().replace(/\s+/g, '-');
  return <span className={`badge st-${normalized}`}>{status}</span>;
}
