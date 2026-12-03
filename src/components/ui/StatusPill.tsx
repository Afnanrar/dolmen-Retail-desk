interface StatusPillProps {
  label: string;
  tone?: 'teal' | 'amber' | 'muted' | 'danger';
  showDot?: boolean;
}

export function StatusPill({
  label,
  tone = 'teal',
  showDot = true,
}: StatusPillProps) {
  const toneClass =
    tone === 'amber'
      ? 'rd-pill-amber'
      : tone === 'muted'
        ? 'rd-pill-muted'
        : tone === 'danger'
          ? 'rd-pill-danger'
          : '';

  return (
    <span className={`rd-pill ${toneClass}`}>
      {showDot ? <span className="rd-dot" aria-hidden="true" /> : null}
      {label}
    </span>
  );
}
