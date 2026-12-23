import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSync } from 'esbuild';

const root = process.cwd();
const output = join(root, 'dist');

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
writeFileSync(join(output, 'index.html'), `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Bug Tracking System</title>
    <link rel="stylesheet" href="/styles.css">
    <script src="/app.js" defer></script>
  </head>
  <body><div id="root"></div></body>
</html>
`);
