import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

// Used by `cf dev`, `cf build` and `cf deploy` to bundle the Worker (src/worker.js).
export default defineConfig({
    plugins: [cloudflare()],
});
