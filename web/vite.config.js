import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { checkEnv } from './check-env.js';

export default defineConfig(({ command, mode }) => {
  if (command === 'build') checkEnv(loadEnv(mode, import.meta.dirname, 'VITE_'));
  return {
    plugins: [react()],
    // Keep this absolute. With './', a reload of /tips/1 looks for the files in /tips/assets/.
    base: '/',
    // Only for `npm run dev`: the function from dev/server.js, on the same address as the page.
    server: { proxy: { '/server/tips_api': 'http://127.0.0.1:3000' } },
  };
});
