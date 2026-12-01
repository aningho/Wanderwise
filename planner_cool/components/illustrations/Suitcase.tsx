export function Suitcase({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 210"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#17211F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M78 58V40a20 20 0 0 1 20-20h24a20 20 0 0 1 20 20v18" fill="none" strokeWidth="6" />
        <rect x="20" y="58" width="180" height="124" rx="16" fill="#FF5A1F" />
        <path d="M20 88h180" stroke="#17211F" strokeWidth="3" />
        <path d="M56 58v124M164 58v124" stroke="#FFC43D" strokeWidth="8" />
        <circle cx="110" cy="122" r="28" fill="#FFC43D" />
        <path d="M96 126c6-12 22-12 28 0" fill="none" />
        <circle cx="102" cy="116" r="2.5" fill="#17211F" stroke="none" />
        <circle cx="118" cy="116" r="2.5" fill="#17211F" stroke="none" />
        <path d="M36 182v10M184 182v10" strokeWidth="8" />
        <path d="M150 74l6-12 6 12Z" fill="#CFE6FF" />
      </g>
    </svg>
  );
}
