/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        'user-primary': '#7445ff',
        'user-text': '#2d2d2d',
        'user-paragraph': 'rgba(45, 45, 45, 0.6)',
        'user-input-border': 'rgba(45, 45, 45, 0.16)',
        'user-border': 'rgba(45, 45, 45, 0.1)',
        'user-error': '#dc3c22',
        'user-success': '#14ae6f',
        'user-bg-one': '#f5f7f9',
        kesh: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
        },
      },
    },
  },
  plugins: [],
};

