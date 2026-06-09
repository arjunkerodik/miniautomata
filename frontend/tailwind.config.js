/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        darkBg: '#0f172a',
        darkCard: '#1e293b',
        accentBlue: '#3b82f6',
        accentGreen: '#10b981',
        accentOrange: '#f97316',
      }
    },
  },
  plugins: [],
}
