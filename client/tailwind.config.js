/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        lounge: {
          950: '#07110e',
          900: '#0c1b16',
          800: '#132a22',
          700: '#1c3e32',
        },
        gold: {
          400: '#f4c95d',
          500: '#eab308',
          600: '#ca8a04',
        },
      },
    },
  },
  plugins: [],
};
