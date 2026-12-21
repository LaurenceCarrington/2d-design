// Configures repository-relative assets and builds an opt-in offline application cache.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Lists public files using paths relative to the deployed repository. */
function publicFiles(directory: string, prefix = ''): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const name = prefix + entry.name;
    return entry.isDirectory()
      ? publicFiles(join(directory, entry.name), `${name}/`)
      : [name];
  });
}

/** Emits a worker containing the exact production assets for this build. */
function offlineWorker(): Plugin {
  return {
    name: 'local-offline-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      // Vite emits index.html later in this hook, but it is always needed offline.
      const files = [
        ...new Set([
          'index.html',
          ...Object.keys(bundle),
          ...publicFiles('public'),
        ]),
      ].sort();
      const hash = createHash('sha256').update(JSON.stringify(files));
      hash.update(readFileSync('src/storage/offline-worker.js'));
      hash.update(readFileSync('index.html'));
      for (const asset of Object.values(bundle))
        hash.update(asset.type === 'chunk' ? asset.code : asset.source);
      for (const file of publicFiles('public'))
        hash.update(readFileSync(join('public', file)));
      const version = hash.digest('hex').slice(0, 16);
      const source = readFileSync('src/storage/offline-worker.js', 'utf8')
        .replace('__CACHE_VERSION__', JSON.stringify(version))
        .replace('__PRECACHE_FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'offline-worker.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [offlineWorker()],
  // Geometry uses the core API only. Leave the PaperScript compiler out of the editor.
  resolve: {
    alias: [{ find: /^paper$/, replacement: 'paper/dist/paper-core.js' }],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Stable dependency chunks can stay cached between application updates.
          groups: [
            { name: 'icons', test: /node_modules\/@phosphor-icons\// },
            { name: 'paper-core', test: /node_modules\/paper\// },
            {
              name: 'three-core',
              test: /node_modules\/three\/build\/three\.core\.js/,
            },
          ],
        },
      },
    },
  },
});
