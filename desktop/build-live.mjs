import { build } from 'esbuild'
// Only the speech pipeline is used. Do not package the image processing stack.
await build({
  entryPoints: ['desktop/live.mjs'],
  outfile: 'desktop/live.bundle.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['onnxruntime-common', 'onnxruntime-node'],
  plugins: [
    {
      name: 'speech-only',
      setup(builder) {
        builder.onResolve({ filter: /^sharp$/ }, () => ({
          path: 'sharp',
          namespace: 'unused',
        }))
        builder.onLoad({ filter: /.*/, namespace: 'unused' }, () => ({
          contents:
            "export default function unused(){throw Error('Images are unavailable in the speech runtime.')}",
        }))
      },
    },
  ],
})
