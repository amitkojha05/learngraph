import type { Config } from 'tailwindcss';

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0E1220',
        panel: '#161B2C',
        line: '#262D42',
        body: '#E8EAF3',
        mut: '#8B93AC',
        accent: '#8B7CFF',
        teal: '#4ED6B8',
        amber: '#F2A65A',
        rose: '#F0647E',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config;
