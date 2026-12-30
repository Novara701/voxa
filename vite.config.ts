export default {
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 2200 },
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
}
