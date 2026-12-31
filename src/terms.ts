// Turbo uses Whisper's multilingual vocabulary. The start and previous-text
// tokens differ from the English-only checkpoints. Force English transcription
// and keep the vocabulary plus generated text inside the decoder's 448 slots.
export function coursePrompt(tokenizer: any, terms: string, turbo = false) {
  const hints: number[] = []
  for (const term of terms
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 32)) {
    if (term.length > 55) continue
    const ids: number[] = tokenizer.encode((hints.length ? ', ' : ' ') + term, {
      add_special_tokens: false,
    })
    if (
      ids.length &&
      ids.every((id) => id < (turbo ? 50257 : 50256)) &&
      hints.length + ids.length <= 160
    )
      hints.push(...ids)
  }
  if (!hints.length) return null
  return turbo
    ? [50362, ...hints, 50258, 50259, 50360, 50364]
    : [50360, ...hints, 50257, 50362]
}
