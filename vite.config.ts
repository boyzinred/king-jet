import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Served from the domain root on Vercel; BASE_PATH allows a sub-path host.
export default defineConfig(() => ({
  base: process.env.BASE_PATH ?? '/',
  plugins: [svelte()],
  server: { port: 5173 },
}));
