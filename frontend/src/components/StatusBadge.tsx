interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const normalized = status.toUpperCase();
  let cls = 'badge';
  if (normalized === 'VERIFIED' || normalized === 'OPEN' || normalized === 'COMPLETED') {
    cls += ' badge-green';
  } else if (normalized === 'PENDING' || normalized === 'BOOKED') {
    cls += ' badge-amber';
  } else if (normalized === 'REJECTED' || normalized === 'CANCELLED') {
    cls += ' badge-red';
  }
  return <span className={cls}>{normalized}</span>;
}
