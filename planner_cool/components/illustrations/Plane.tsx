export function Plane({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 150"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#17211F" strokeWidth="3" strokeLinejoin="round">
        <path d="M18 96 178 38l-58 70-10 30-18-24Z" fill="#FF5A1F" />
        <path d="M18 96l74 18 28-6-18-24Z" fill="#FFC43D" />
        <path d="M92 114l18 24 10-30Z" fill="#FBF3E7" />
        <path d="M14 132c28 8 62 8 92-4" fill="none" strokeDasharray="4 7" strokeLinecap="round" />
      </g>
    </svg>
  );
}
