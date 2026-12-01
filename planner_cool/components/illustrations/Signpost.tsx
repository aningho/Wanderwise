export function Signpost({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 280"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#17211F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M116 64v196" strokeWidth="8" />
        <path d="M104 250h24" strokeWidth="6" />
        <path d="M36 62h148l22 24-22 24H36Z" fill="#FFC43D" />
        <path d="M204 130H56l-22 24 22 24h148Z" fill="#FF5A1F" />
        <path d="M36 198h128l22 24-22 24H36Z" fill="#CFE6FF" />
        <g fill="#17211F" stroke="none" fontFamily="var(--font-dm-sans), sans-serif" fontSize="15" fontWeight="700" letterSpacing="1">
          <text x="54" y="94">EXPLORE</text>
          <text x="58" y="162">WANDER</text>
          <text x="54" y="230">REPEAT</text>
        </g>
        <path d="M170 62l8-12 8 12M170 198l8-12 8 12" fill="none" />
      </g>
    </svg>
  );
}
