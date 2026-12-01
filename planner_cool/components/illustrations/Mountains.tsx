export function Mountains({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 600 280"
      className={className}
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="none"
    >
      <g stroke="#17211F" strokeWidth="3" strokeLinejoin="round">
        <path d="M0 280V190l95-88 52 44 78-96 96 104 50-42 88 92 60-58 81 74V280Z" fill="#0E5A55" />
        <path d="M225 50 302 146l-34 24-30-26-28 28-25-18Z" fill="#FBF3E7" />
        <path d="M105 102l42 36-26 18-20-18-18 20-22-14Z" fill="#FBF3E7" />
        <path d="M315 150l30-32 38 42-28 20-18-16-16 14Z" fill="#CFE6FF" opacity="0.85" />
        <path d="M470 120l44 40-26 22-20-18-16 16-26-22Z" fill="#FFC43D" />
        <path d="M0 280h600" strokeWidth="4" />
        <path d="M0 236c70-18 140-18 210 0s150 18 220 0 120-14 170 2" fill="none" stroke="#FFC43D" strokeWidth="4" />
      </g>
    </svg>
  );
}
