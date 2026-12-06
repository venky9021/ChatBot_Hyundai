/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        hyundai: {
          navy: '#002C5F',
          'navy-dark': '#001E42',
          blue: '#00AAD2',
          'sky-tint': '#EBF6FA',
          sand: '#E4DCD3',
          canvas: '#F5F7FA',
          charcoal: '#1A202C',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
