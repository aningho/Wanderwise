export function Train({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 300 170"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#17211F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M24 36h220v88H24Z" fill="#FF5A1F" />
        <path d="M24 36h220v22H24Z" fill="#FFC43D" />
        <path d="M48 72h58v28H48Z" fill="#CFE6FF" />
        <path d="M122 72h58v28h-58Z" fill="#CFE6FF" />
        <path d="M196 72h28v28h-28Z" fill="#FBF3E7" />
        <path d="M24 124h220v14H24Z" fill="#17211F" />
        <circle cx="72" cy="146" r="16" fill="#17211F" />
        <circle cx="72" cy="146" r="6" fill="#FBF3E7" />
        <circle cx="196" cy="146" r="16" fill="#17211F" />
        <circle cx="196" cy="146" r="6" fill="#FBF3E7" />
        <path d="M250 60h22v34h-22Z" fill="#0E5A55" />
        <path d="M256 52c0-8 5-14 12-14" fill="none" />
        <path d="M232 30c10-14 26-16 36-8" fill="none" strokeDasharray="4 6" />
        <path d="M0 160h300" strokeWidth="4" />
      </g>
    </svg>
  );
}
