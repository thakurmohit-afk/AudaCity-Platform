import { build } from 'esbuild'
import { copyFile } from 'node:fs/promises'
await build({
  entryPoints: ['src/main.tsx'],
  outdir: 'dist',
  bundle: true,
  minify: true,
  target: 'chrome110',
  loader: { '.woff2': 'file', '.woff': 'file', '.webp': 'file', '.png': 'file' },
  legalComments: 'external',
})
await copyFile('src/index.html', 'dist/index.html')
for (const name of [
  '@fontsource-variable/manrope',
  '@fontsource/yellowtail',
  'react',
  'react-dom',
  'lucide-react',
  'motion',
  'framer-motion',
  'motion-dom',
  'motion-utils',
  'scheduler',
]) {
  const target = name.split('/').at(-1)
  await copyFile(
    'node_modules/' + name + (name.includes('motion') ? '/LICENSE.md' : '/LICENSE'),
    'dist/' + target + '-LICENSE.txt',
  )
}
