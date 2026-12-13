/** @type {import('tailwindcss').Config} */
import colors from "tailwindcss/colors";

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Single source of truth for the accent colour. Change here to re-theme the app.
        brand: colors.emerald,
      },
      fontFamily: {
        sans: ['"DM Sans"', '"Segoe UI"', "system-ui", "sans-serif"],
        display: ["Manrope", '"DM Sans"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
