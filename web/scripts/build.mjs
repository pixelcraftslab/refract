import * as esbuild from 'esbuild';
import fs from 'node:fs';
const OUT = 'site';
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync('public', OUT, { recursive: true });
const opts = { entryPoints: ['src/main.js'], bundle: true, format: 'esm', target: 'es2020', outfile: `${OUT}/app.js`, minify: true, loader: { '.json': 'json' } };
if (process.argv.includes('--serve')) {
  const ctx = await esbuild.context({ ...opts, minify: false, sourcemap: true });
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: OUT, port: 5174 });
  console.log(`http://localhost:${port}`);
} else {
  await esbuild.build(opts);
  console.log(`built ${OUT}/app.js ${(fs.statSync(`${OUT}/app.js`).size / 1024).toFixed(0)} KB`);
}
