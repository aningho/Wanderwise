export function Stamp({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 190"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#17211F" strokeWidth="3" strokeLinejoin="round">
        <path
          d="M12 22h136v146H12Z"
          fill="#FFFDF8"
          strokeDasharray="6 6"
          strokeWidth="4"
        />
        <rect x="30" y="40" width="100" height="110" fill="#FFC43D" />
        <circle cx="80" cy="82" r="24" fill="#FF5A1F" />
        <path d="M40 124l24-30 18 22 16-18 22 26Z" fill="#0E5A55" />
        <path d="M40 124h80" strokeWidth="3" />
        <path d="M48 146h64" stroke="#17211F" strokeWidth="3" strokeDasharray="3 4" />
        <g fill="#17211F" stroke="none" fontFamily="var(--font-anton), Impact, sans-serif" fontSize="15" letterSpacing="2">
          <text x="50" y="166">WANDER</text>
        </g>
      </g>
    </svg>
  );
}
