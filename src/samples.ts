import { save, all } from './storage'
import { decode, peaks } from './engine'
import references from './references.json'
export async function seed() {
  if (localStorage.voxaSamples || (await all()).length) return
  const titles = ['The Niger Delta', 'Invoice payment terms', 'Weather in Uyo']
  localStorage.voxaSamples = '1'
  for (const [i, title] of titles.entries()) {
    const file = await (await fetch('/clip-' + i + '.mp3')).blob()
    const a = await decode(file)
    await save(
      {
        id: 'sample-' + i,
        title,
        date: Date.now() - 86400000 * (i + 1),
        sample: true,
        mode: i === 1 ? 'Record only' : 'Live transcription',
        duration: a.length / 16000,
        transcript: i === 1 ? '' : references[i],
        size: file.size,
        type: 'audio/mpeg',
        peaks: peaks(a),
      },
      file,
    )
  }
}
