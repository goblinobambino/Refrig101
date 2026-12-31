import {createHash} from 'node:crypto';
import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join, relative, resolve, sep} from 'node:path';
import react from '@vitejs/plugin-react';
import {defineConfig, type Plugin} from 'vite';

/** Writes sw.js from what was really built, so no file can be forgotten and any change gives a new version. */
function offline(): Plugin {
  let out = '';
  return {name: 'offline', apply: 'build', configResolved(c) { out = resolve(c.root, c.build.outDir); }, closeBundle: {order: 'post', sequential: true, handler() {
    const walk = (d: string): string[] => readdirSync(d, {withFileTypes: true}).flatMap(f => f.isDirectory() ? walk(join(d, f.name)) : [join(d, f.name)]), print = (b: Buffer | string) => createHash('sha256').update(b).digest('hex').slice(0, 10);
    const files = walk(out).map(f => relative(out, f).split(sep).join('/')).filter(f => f !== 'sw.js' && !f.endsWith('.map') && !f.split('/').some(p => p.startsWith('.'))).sort().map(f => [f === 'index.html' ? './' : f.split('/').map(encodeURIComponent).join('/'), print(readFileSync(join(out, f)))]);
    const src = readFileSync(resolve(import.meta.dirname, 'src/sw.template.js'), 'utf8'), version = print(JSON.stringify(files) + src);
    writeFileSync(join(out, 'sw.js'), src.replace('__VERSION__', version).replace('/*FILES*/[]', JSON.stringify(files)));
    console.log(`offline: ${files.length} files, version ${version}`);
  }}};
}
export default defineConfig({
  base: './', // works from any folder, such as https://name.github.io/anything/
  plugins: [react(), offline()], worker: {format: 'es'}, optimizeDeps: {exclude: ['@sqlite.org/sqlite-wasm']},
  build: {target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500},
});
