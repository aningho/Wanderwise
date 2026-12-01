export function Compass({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 160"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#17211F" strokeWidth="3" strokeLinejoin="round">
        <circle cx="80" cy="80" r="66" fill="#FBF3E7" />
        <circle cx="80" cy="80" r="56" fill="#CFE6FF" />
        <path d="M80 30 92 80 80 130 68 80Z" fill="#FF5A1F" />
        <path d="M30 80 80 68l50 12-50 12Z" fill="#FFC43D" />
        <circle cx="80" cy="80" r="8" fill="#17211F" />
        <circle cx="80" cy="80" r="3" fill="#FBF3E7" stroke="none" />
        <path d="M80 14v10M80 136v10M14 80h10M136 80h10" strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
  );
}
