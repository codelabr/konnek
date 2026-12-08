/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'teams-blue': '#6264A7',
        'teams-purple': '#464775',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'fade-out': {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        'macos-scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.7)' },
          '80%': { opacity: '1', transform: 'scale(1.02)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'macos-scale-out': {
          '0%': { opacity: '1', transform: 'scale(1)' },
          '100%': { opacity: '0', transform: 'scale(0.7)' },
        },
        'shimmer': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        'shimmer-text': {
          '0%': { backgroundPosition: '200% center' },
          '100%': { backgroundPosition: '-200% center' },
        },
        'pulse-slow': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.7', transform: 'scale(0.95)' },
        },
        'shake': {
          '0%, 100%': { transform: 'translateX(0)' },
          '10%, 30%, 50%, 70%, 90%': { transform: 'translateX(-4px)' },
          '20%, 40%, 60%, 80%': { transform: 'translateX(4px)' },
        },
        'float': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        'float-subtle': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-4px)' },
        },
        'drift': {
          '0%, 100%': { transform: 'translate(0, 0) rotate(0deg)', opacity: '0.6' },
          '25%': { transform: 'translate(4px, -6px) rotate(5deg)', opacity: '0.8' },
          '50%': { transform: 'translate(-2px, -10px) rotate(-3deg)', opacity: '0.5' },
          '75%': { transform: 'translate(3px, -4px) rotate(4deg)', opacity: '0.7' },
        },
      },
      animation: {
        'fade-in': 'fade-in 200ms ease-out',
        'fade-out': 'fade-out 150ms ease-in forwards',
        'macos-scale-in': 'macos-scale-in 280ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        'macos-scale-out': 'macos-scale-out 200ms cubic-bezier(0.4, 0, 0.7, 0.2) forwards',
        'shimmer': 'shimmer 2s ease-in-out infinite',
        'shimmer-text': 'shimmer-text 3s ease-in-out infinite',
        'pulse-slow': 'pulse-slow 2s ease-in-out infinite',
        'shake': 'shake 0.5s ease-in-out',
        'float': 'float 3s ease-in-out infinite',
        'float-subtle': 'float-subtle 2.5s ease-in-out infinite',
        'drift': 'drift 4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
