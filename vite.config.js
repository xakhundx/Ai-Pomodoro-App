import process from 'node:process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Use root '/' automatically on Vercel or when VITE_BASE_PATH is set,
// while preserving '/Ai-Pomodoro-App/' for GitHub Pages deployments.
const base =
  process.env.VERCEL === '1' || process.env.VERCEL === 'true'
    ? '/'
    : process.env.VITE_BASE_PATH || '/Ai-Pomodoro-App/';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base,
});
