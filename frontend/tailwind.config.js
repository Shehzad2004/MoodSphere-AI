/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk Variable"', "system-ui", "sans-serif"],
        sans: ['"Inter Variable"', "system-ui", "sans-serif"],
      },
      colors: {
        ink: { 950: "#03040c", 900: "#070a1a", 800: "#0c1130", 700: "#141a42" },
        cyan: { glow: "#22e4ff" },
        violet: { glow: "#a855f7" },
      },
      boxShadow: {
        glow: "0 0 30px -5px rgba(34,228,255,0.45)",
        "glow-violet": "0 0 40px -8px rgba(168,85,247,0.6)",
        glass: "inset 0 1px 0 0 rgba(255,255,255,0.06), 0 20px 60px -20px rgba(0,0,0,0.7)",
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg,#22e4ff 0%,#6d7bff 45%,#a855f7 100%)",
      },
      keyframes: {
        scan: { "0%": { top: "0%" }, "100%": { top: "100%" } },
        shimmer: { "0%": { backgroundPosition: "-400px 0" }, "100%": { backgroundPosition: "400px 0" } },
        "pulse-ring": { "0%": { transform: "scale(.9)", opacity: ".8" }, "100%": { transform: "scale(1.6)", opacity: "0" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-10px)" } },
        "spin-slow": { to: { transform: "rotate(360deg)" } },
      },
      animation: {
        scan: "scan 2.2s ease-in-out infinite alternate",
        shimmer: "shimmer 1.6s linear infinite",
        "pulse-ring": "pulse-ring 1.8s cubic-bezier(.2,.6,.4,1) infinite",
        float: "float 6s ease-in-out infinite",
        "spin-slow": "spin-slow 18s linear infinite",
      },
    },
  },
  plugins: [],
};
