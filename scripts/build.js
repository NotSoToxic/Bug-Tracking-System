import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildSync } from 'esbuild';

const root = process.cwd();
const output = join(root, 'public');

mkdirSync(output, { recursive: true });
buildSync({
  entryPoints: [join(root, 'App.js')],
  bundle: true,
  minify: true,
  outfile: join(output, 'app.js'),
  loader: { '.js': 'jsx' },
  jsx: 'automatic'
});
copyFileSync(join(root, 'styles.css'), join(output, 'styles.css'));
copyFileSync(
  join(root, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),
  join(output, 'inter.woff2')
);
