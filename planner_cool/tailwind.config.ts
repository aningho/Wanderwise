import type { Config } from "tailwindcss";

/*
 * WanderWise "sunny travel poster" theme.
 *
 * Colours are defined once as CSS variables in app/globals.css. Tailwind maps
 * those channels so opacity modifiers (bg-paper/80, text-ink/70) work. The old
 * class names (`primary`, `accent`, `surface`, `border`) are kept as aliases so
 * existing components pick up the new palette without behavioural changes.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "rgb(var(--paper-rgb) / <alpha-value>)",
        card: {
          DEFAULT: "rgb(var(--card-rgb) / <alpha-value>)",
          foreground: "rgb(var(--ink-rgb) / <alpha-value>)",
        },
        ink: "rgb(var(--ink-rgb) / <alpha-value>)",
        muted: "rgb(var(--muted-rgb) / <alpha-value>)",
        coral: "rgb(var(--coral-rgb) / <alpha-value>)",
        ember: "rgb(var(--ember-rgb) / <alpha-value>)",
        lagoon: "rgb(var(--lagoon-rgb) / <alpha-value>)",
        sun: "rgb(var(--sun-rgb) / <alpha-value>)",
        sky: "rgb(var(--sky-rgb) / <alpha-value>)",
        travel: {
          DEFAULT: "rgb(var(--travel-rgb) / <alpha-value>)",
          foreground: "rgb(var(--travel-foreground-rgb) / <alpha-value>)",
        },

        primary: {
          DEFAULT: "rgb(var(--coral-rgb) / <alpha-value>)",
          hover: "rgb(var(--coral-light-rgb) / <alpha-value>)",
          foreground: "rgb(var(--ink-rgb) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "rgb(var(--ember-rgb) / <alpha-value>)",
          strong: "rgb(var(--coral-rgb) / <alpha-value>)",
          soft: "rgb(var(--accent-soft-rgb) / <alpha-value>)",
        },
        surface: "rgb(var(--card-rgb) / <alpha-value>)",
        border: "rgb(var(--border-rgb) / <alpha-value>)",

        background: "rgb(var(--paper-rgb) / <alpha-value>)",
        foreground: "rgb(var(--ink-rgb) / <alpha-value>)",
        popover: {
          DEFAULT: "rgb(var(--card-rgb) / <alpha-value>)",
          foreground: "rgb(var(--ink-rgb) / <alpha-value>)",
        },
        secondary: {
          DEFAULT: "rgb(var(--sun-rgb) / <alpha-value>)",
          foreground: "rgb(var(--ink-rgb) / <alpha-value>)",
        },
        destructive: {
          DEFAULT: "rgb(var(--danger-rgb) / <alpha-value>)",
          foreground: "rgb(var(--card-rgb) / <alpha-value>)",
        },
        input: "rgb(var(--border-rgb) / <alpha-value>)",
        ring: "rgb(var(--ember-rgb) / <alpha-value>)",
        success: {
          DEFAULT: "rgb(var(--success-rgb) / <alpha-value>)",
          soft: "rgb(var(--success-soft-rgb) / <alpha-value>)",
        },
        warning: {
          DEFAULT: "rgb(var(--warning-rgb) / <alpha-value>)",
          soft: "rgb(var(--warning-soft-rgb) / <alpha-value>)",
        },
        danger: {
          DEFAULT: "rgb(var(--danger-rgb) / <alpha-value>)",
          soft: "rgb(var(--danger-soft-rgb) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: ["var(--font-dm-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-anton)", "Impact", "Haettenschweiler", "sans-serif"],
        script: ["var(--font-caveat)", "cursive"],
      },
      borderRadius: {
        card: "28px",
        pill: "999px",
        input: "14px",
        glass: "28px",
        inner: "16px",
      },
      boxShadow: {
        hard: "6px 6px 0 rgb(var(--ink-rgb) / 1)",
        "hard-sm": "4px 4px 0 rgb(var(--ink-rgb) / 1)",
        "hard-lg": "10px 10px 0 rgb(var(--ink-rgb) / 1)",
        soft: "0 2px 0 rgb(var(--ink-rgb) / 0.08)",
        glass: "6px 6px 0 rgb(var(--ink-rgb) / 1)",
        "glass-hover": "8px 8px 0 rgb(var(--ink-rgb) / 1)",
        lift: "6px 6px 0 rgb(var(--ink-rgb) / 1)",
      },
      transitionTimingFunction: {
        soft: "cubic-bezier(0.22, 1, 0.36, 1)",
        expo: "expo.out",
      },
      transitionDuration: {
        hover: "250ms",
      },
      keyframes: {
        rise: {
          from: { opacity: "0", transform: "translateY(16px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "rise-in": {
          from: { opacity: "0", transform: "translateY(18px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        stamp: {
          "0%": { transform: "scale(0.86) rotate(-3deg)" },
          "55%": { transform: "scale(1.08) rotate(1deg)" },
          "100%": { transform: "scale(1) rotate(0deg)" },
        },
        bob: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-7px)" },
        },
        "spin-slow": {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-10px)" },
        },
        drift: {
          "0%, 100%": { transform: "translateX(0px)" },
          "50%": { transform: "translateX(24px)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "200% 0" },
          "100%": { backgroundPosition: "-200% 0" },
        },
      },
      animation: {
        rise: "rise 0.5s cubic-bezier(0.22,1,0.36,1) both",
        "rise-in": "rise-in 0.55s cubic-bezier(0.22,1,0.36,1) both",
        marquee: "marquee 42s linear infinite",
        stamp: "stamp 0.32s cubic-bezier(0.22,1,0.36,1)",
        bob: "bob 5s ease-in-out infinite",
        "spin-slow": "spin-slow 18s linear infinite",
        float: "float 7s ease-in-out infinite",
        drift: "drift 12s ease-in-out infinite",
        shimmer: "shimmer 1.6s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
