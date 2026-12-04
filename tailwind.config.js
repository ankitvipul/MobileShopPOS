/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: { 50:'#eff6ff',100:'#dbeafe',500:'#3b82f6',600:'#2563eb',700:'#1d4ed8',900:'#1e3a8a' },
        success: { 500:'#22c55e', 600:'#16a34a' },
        danger:  { 500:'#ef4444', 600:'#dc2626' },
        warning: { 500:'#f59e0b', 600:'#d97706' },
        shop: { bg:'#0f172a', card:'#1e293b', border:'#334155', text:'#e2e8f0', muted:'#94a3b8' }
      },
      fontFamily: {
        sans: ['Inter','system-ui','sans-serif'],
        mono: ['JetBrains Mono','monospace'],
      }
    },
  },
  plugins: [],
};
