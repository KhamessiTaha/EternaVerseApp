/** @type {import('tailwindcss').Config} */
// Spectral lines (docs/superpowers/specs/2026-12-30-spectral-lines-ui-design.md).
// The tokens mirror src/components/game/ui/theme.js. src/styleGuard.test.js
// keeps the pre-rework names (void, ink, accent, mono...) from coming back.
const SERIF = ['"Spectral"', 'Georgia', 'serif'];
const COND = ['"Barlow Semi Condensed"', '"Segoe UI"', 'sans-serif'];

export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        star: { DEFAULT: '#EEE8DA', 2: '#ABA597', 3: '#736E64' },
        hbeta: '#8AAEFF',
        halpha: '#F2645E',
        oiii: '#72DBBB',
        sodium: '#F5BA4E',
        curator: '#C9B7FF',
        ground: 'rgba(6, 7, 12, 0.94)',
        space: '#05060B',
        hair: { DEFAULT: '#1D1C1F', bright: '#333230' },
      },
      fontFamily: {
        serif: SERIF,
        cond: COND,
        sans: COND,
      },
    },
  },
  plugins: [],
}
