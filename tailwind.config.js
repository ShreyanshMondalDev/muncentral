/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f4f6f9',
          100: '#e7ebf2',
          200: '#c9d3e3',
          300: '#9db0cd',
          400: '#6c86ad',
          500: '#4c6891',
          600: '#3c5378',
          700: '#324461',
          800: '#2c3a52',
          900: '#1f2c40',
          950: '#131c2b',
        },
        accent: {
          50: '#f2f8f5',
          100: '#dfefe6',
          200: '#c0dfcd',
          300: '#94c7ab',
          400: '#64a886',
          500: '#448d6b',
          600: '#337055',
          700: '#2a5945',
          800: '#244739',
          900: '#1d3a30',
        },
        gold: {
          50: '#fbf7eb',
          100: '#f6ecd0',
          200: '#eed8a3',
          300: '#e3bd6b',
          400: '#dba548',
          500: '#cf8c2f',
          600: '#b06e25',
          700: '#8d5422',
          700: '#8d5422',
          800: '#744423',
          900: '#603a20',
        },
        error: {
          50: '#fef2f2', 100: '#fee2e2', 500: '#ef4444', 600: '#dc2626', 700: '#b91c1c',
        },
        warning: {
          50: '#fefce8', 100: '#fef9c3', 500: '#eab308', 600: '#ca8a04', 700: '#a16207',
        },
        success: {
          50: '#f0fdf4', 100: '#dcfce7', 500: '#22c55e', 600: '#16a34a', 700: '#15803d',
        },
      },
      fontFamily: {
        sans: ['"Public Sans"', 'system-ui', 'sans-serif'],
        serif: ['"Source Serif 4"', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(19, 28, 43, 0.08), 0 1px 2px -1px rgba(19, 28, 43, 0.06)',
        lift: '0 4px 12px -2px rgba(19, 28, 43, 0.12)',
      },
    },
  },
  plugins: [],
};
