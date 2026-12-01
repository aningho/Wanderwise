export function Sun({
  className,
  tone = "sun",
}: {
  className?: string;
  tone?: "sun" | "coral" | "paper";
}) {
  const rays = Array.from({ length: 12 }, (_, index) => index * 30);
  const fill = tone === "coral" ? "#FF5A1F" : tone === "paper" ? "#FBF3E7" : "#FFC43D";
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="#17211F" strokeWidth="3" strokeLinecap="round">
        {rays.map((angle) => (
          <line
            key={angle}
            x1="60"
            y1="8"
            x2="60"
            y2="20"
            transform={`rotate(${angle} 60 60)`}
            stroke={fill}
            strokeWidth="5"
          />
        ))}
        <circle cx="60" cy="60" r="27" fill={fill} />
        <path d="M45 62c4 5 9 7 15 7s11-2 15-7" fill="none" stroke="#17211F" strokeWidth="3" />
        <circle cx="50" cy="52" r="2.4" fill="#17211F" stroke="none" />
        <circle cx="70" cy="52" r="2.4" fill="#17211F" stroke="none" />
      </g>
    </svg>
  );
}
