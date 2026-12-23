import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Kept separate from vite.config.ts, which requires the PORT and BASE_PATH
// environment variables that only exist when the dev server runs.
export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
