import type { Prefs } from './storage'

export type Model = Prefs['model']
export const models = ['base', 'tiny', 'small', 'turbo'] as const
export const bundledModel = (model: Model) =>
  model === 'base' || model === 'tiny'
export const speechSource = (model: Model) =>
  model === 'turbo'
    ? {
        repo: 'onnx-community/whisper-large-v3-turbo',
        revision: '20ccdf3fb3c2a33b7f66a4da0ce50b4b1c2db0c0',
      }
    : { repo: 'Xenova/whisper-' + model + '.en', revision: 'main' }
