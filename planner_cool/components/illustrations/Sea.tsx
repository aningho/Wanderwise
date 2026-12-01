export function Sea({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 600 200"
      className={className}
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="none"
    >
      <g stroke="#17211F" strokeWidth="3" strokeLinejoin="round">
        <path d="M0 38c60-24 112 16 174 0s122-30 188-6 148 20 238-4v172H0Z" fill="#0E5A55" />
        <path d="M0 86c72-20 126 18 196 2s132-26 202-2 128 18 202-4" fill="none" stroke="#FBF3E7" strokeWidth="4" strokeLinecap="round" />
        <path d="M0 130c70-20 132 18 204 2s142-26 212-2 122 18 184-4" fill="none" stroke="#CFE6FF" strokeWidth="4" strokeLinecap="round" />
        <path d="M0 174c78-18 138 18 214 2s148-24 218 0 118 16 168 0" fill="none" stroke="#FFC43D" strokeWidth="3" strokeLinecap="round" />
        <path d="M390 24v48M370 36h40" stroke="#FBF3E7" strokeWidth="3" />
      </g>
    </svg>
  );
}
