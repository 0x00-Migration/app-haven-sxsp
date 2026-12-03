// Builds the static pure-JS WebCrypto shim loaded before Haven's scripts.
// The output is committed because acdev build does not run project scripts.
import { build } from 'bun'

const result = await build({
  entrypoints: ['src/crypto/haven-subtle.js'],
  outdir: 'upstream/public/js',
  naming: 'haven-subtle.js',
  target: 'browser',
  format: 'iife',
  minify: true,
  sourcemap: 'none',
})

if (!result.success) {
  for (const log of result.logs) console.error(log)
  process.exit(1)
}

console.log('built upstream/public/js/haven-subtle.js')
