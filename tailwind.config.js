/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        heading: ["Sora", "sans-serif"],
        body: ["Plus Jakarta Sans", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      colors: {
        navy: {
          950: "#17181B",
          900: "#1E2023",
          800: "#26282A",
          700: "#303236",
          600: "#3B3D42",
        },
        electric: {
          DEFAULT: "#F2994A",
          light: "#FFB36B",
          dark: "#D9730D",
        },
        cyan: {
          DEFAULT: "#8C87F5",
          light: "#B0ACFF",
          dark: "#5B54D6",
        },
        war: {
          DEFAULT: "#FF5C5C",
          orange: "#C81E3A",
          dark: "#A8142E",
        },
        ember: { DEFAULT: "#F2994A", dark: "#D9730D" },
        indigo: { DEFAULT: "#8C87F5", dark: "#5B54D6" },
        violet: { DEFAULT: "#A78BFA", dark: "#7C3AED" },
        "violet-brand": { DEFAULT: "#F2994A" },
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "flame": "flame 1.5s ease-in-out infinite",
        "glow-red": "glowRed 2s ease-in-out infinite",
        "count-up": "countUp 0.8s ease-out forwards",
        "slide-up": "slideUp 0.4s ease-out forwards",
        "fade-in": "fadeIn 0.3s ease-out forwards",
        "bounce-in": "bounceIn 0.5s cubic-bezier(0.36, 0.07, 0.19, 0.97) forwards",
      },
      keyframes: {
        flame: {
          "0%, 100%": { transform: "scale(1) rotate(-2deg)" },
          "50%": { transform: "scale(1.1) rotate(2deg)" },
        },
        glowRed: {
          "0%, 100%": { boxShadow: "0 0 20px rgba(239,68,68,0.4)" },
          "50%": { boxShadow: "0 0 40px rgba(239,68,68,0.8), 0 0 80px rgba(239,68,68,0.3)" },
        },
        countUp: {
          from: { opacity: "0", transform: "translateY(20px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        slideUp: {
          from: { opacity: "0", transform: "translateY(30px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        bounceIn: {
          "0%": { transform: "scale(0.3)", opacity: "0" },
          "50%": { transform: "scale(1.05)" },
          "70%": { transform: "scale(0.9)" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
      },
      backgroundImage: {
        "grid-navy": "linear-gradient(rgba(242,153,74,0.04) 1px, transparent 1px), linear-gradient(to right, rgba(242,153,74,0.04) 1px, transparent 1px)",
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
      },
      backgroundSize: {
        "grid-sm": "24px 24px",
      },
    },
  },
  plugins: [],
};
