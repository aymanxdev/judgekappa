export function Logo({ size = 28, reversed = false }: { size?: number; reversed?: boolean }) {
  const bg = reversed ? '#b79dff' : '#6c4ae6';
  const fg = reversed ? '#17141f' : '#ffffff';
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill={bg} />
      <rect x="7" y="7" width="8" height="8" rx="1.5" fill={fg} />
      <rect x="17" y="17" width="8" height="8" rx="1.5" fill={fg} />
      <rect x="17" y="7" width="8" height="8" rx="1.5" fill={fg} opacity="0.28" />
      <rect x="7" y="17" width="8" height="8" rx="1.5" fill={fg} opacity="0.28" />
    </svg>
  );
}
