import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1E3A5F',
          light: '#2D5F8A',
          dark: '#0F2440',
        },
        accent: {
          DEFAULT: '#F97316',
          light: '#FB923C',
          dark: '#EA580C',
        },
        surface: {
          light: '#FFFFFF',
          dark: '#1E293B',
        },
        background: {
          light: '#F8FAFC',
          dark: '#0F172A',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '12px',
        btn: '8px',
        input: '8px',
      },
      fontSize: {
        caption: ['12px', '16px'],
        small: ['14px', '20px'],
        body: ['16px', '24px'],
        h3: ['18px', '28px'],
        h2: ['20px', '28px'],
        h1: ['24px', '32px'],
      },
    },
  },
  plugins: [],
};

export default config;
