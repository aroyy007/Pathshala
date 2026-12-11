import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { homedir } from 'node:os';
import { join } from 'node:path';

// node_modules is a symlink to a non-iCloud folder (~/.cache/pathshala-web) because the
// Documents folder evicts files to iCloud, which made dev-server file reads hang.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173, strictPort: true,
    fs: { allow: ['.', join(homedir(), '.cache', 'pathshala-web')] },
    proxy: { '/api': 'http://127.0.0.1:8000', '/health': 'http://127.0.0.1:8000' },
  },
});
