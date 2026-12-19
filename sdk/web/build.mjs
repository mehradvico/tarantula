import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';

const common = { entryPoints: ['src/index.ts'], bundle: true, target: 'es2020', sourcemap: true, legalComments: 'none' };

// Script-tag build: window.tarantula is available as soon as the file has loaded.
await build({ ...common, format: 'iife', globalName: 'TarantulaSdk', minify: true, sourcemap: 'external', outfile: 'dist/tarantula.min.js' });

// Module build for bundlers (Nuxt, Vite, ...).
await build({ ...common, format: 'esm', outfile: 'dist/tarantula.esm.js' });

const consoleSdk = new URL('../../console/public/sdk/', import.meta.url);
await mkdir(consoleSdk, { recursive: true });
await copyFile(new URL('dist/tarantula.min.js', import.meta.url), new URL('tarantula.min.js', consoleSdk));

console.log('SDK built in dist and copied to console/public/sdk.');
