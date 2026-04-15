/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#2D5A27', // Nexus Green (Brand)
        secondary: '#64748B', // Slate 500
        background: '#F3F5F9', // Duralux Light Gray Bg
        surface: '#FFFFFF', // White cards
        dark: '#1E293B', // Slate 800
        // Dark theme colors
        'dark-bg': '#0f172a', // Slate 900
        'dark-surface': '#1e293b', // Slate 800
        'dark-border': '#334155', // Slate 700
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      boxShadow: {
        'card': '0px 4px 20px rgba(0, 0, 0, 0.03)', // Soft Duralux shadow
      }
    },
  },
  plugins: [],
}
