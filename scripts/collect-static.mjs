// After the build, put the Mini App's files where Vercel looks for them: ./public (our vercel.json)
// and ./dist (Vercel's Vite preset), whatever the project settings say.
import { cpSync, rmSync, existsSync } from 'node:fs';

const src = 'webapp/dist';
if (!existsSync(`${src}/index.html`)) throw new Error(`${src}/index.html is missing: the webapp build failed`);
for (const out of ['public', 'dist']) {
  rmSync(out, { recursive: true, force: true });
  cpSync(src, out, { recursive: true });
  console.log(`copied ${src} -> ${out}`);
}
