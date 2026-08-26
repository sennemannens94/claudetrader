import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        base: {
          950: "#0a0e14",
          900: "#0f1520",
          800: "#141b29",
          700: "#1b2434",
          600: "#263144",
          500: "#3a4863",
        },
        accent: {
          DEFAULT: "#22d3a8",
          dim: "#0f6a56",
        },
        danger: "#f2495c",
        warn: "#f2b84c",
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "Segoe UI", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
