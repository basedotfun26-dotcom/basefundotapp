import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    screens: {
      xs: "420px",
      sm: "640px",
      md: "768px",
      lg: "1024px",
      xl: "1280px",
      "2xl": "1536px",
    },
    extend: {
      colors: {
        // basefun brand blue derived from the official logo (LOGOTIPOBASEFUN.jpg).
        // 500 is the on-logo hex; the rest of the ramp is linearly lightened/darkened.
        base: {
          50: "#eeeaff",
          100: "#d6cdff",
          200: "#ab99ff",
          300: "#8f78ff",
          400: "#5a3eff",
          500: "#1500FF",
          600: "#1100cc",
          700: "#0c0099",
          800: "#080066",
          900: "#040033",
        },
        ink: {
          0: "#000000",
          50: "#05060a",
          100: "#08090f",
          200: "#0c0d14",
          300: "#10121a",
          400: "#171924",
          500: "#1d1f2c",
          600: "#262838",
        },
        line: "rgba(255,255,255,0.07)",
        line2: "rgba(255,255,255,0.12)",
        muted: "rgba(255,255,255,0.50)",
        soft: "rgba(255,255,255,0.75)",
        success: "#10b981",
        successDim: "rgba(16,185,129,0.15)",
        danger: "#ef4444",
        dangerDim: "rgba(239,68,68,0.15)",
        warning: "#f59e0b",
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        display: ['var(--font-inter)', 'ui-sans-serif', 'sans-serif'],
      },
      backgroundImage: {
        'grad-base': 'linear-gradient(135deg, #1500FF 0%, #5a3eff 100%)',
        'grad-hero': 'radial-gradient(1400px circle at 20% 0%, rgba(21,0,255,0.25), transparent 50%), radial-gradient(900px circle at 100% 60%, rgba(21,0,255,0.10), transparent 55%)',
        'grad-grid': "linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)",
      },
      backgroundSize: {
        'grid': '32px 32px',
      },
      boxShadow: {
        'glow-base': '0 0 0 1px rgba(21,0,255,0.45), 0 8px 32px -8px rgba(21,0,255,0.5)',
        'glow-soft': '0 8px 32px -8px rgba(0,0,0,0.6)',
        'inset-line': 'inset 0 1px 0 0 rgba(255,255,255,0.05)',
      },
      borderRadius: {
        'xl2': '12px',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        pulseDot: {
          '0%,100%': { opacity: '1' },
          '50%': { opacity: '.35' },
        },
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        marquee: {
          '0%':   { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
      animation: {
        shimmer: 'shimmer 2s linear infinite',
        pulseDot: 'pulseDot 1.6s ease-in-out infinite',
        fadeUp: 'fadeUp 0.32s ease-out both',
        marquee: 'marquee 240s linear infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
