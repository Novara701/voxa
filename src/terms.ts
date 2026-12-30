// These are the English Whisper tokenizer's start-of-previous-text,
// start-of-transcript and no-timestamp control tokens. Limit the context so
// 220 generated tokens and the prompt always fit the 448-token decoder.
export function coursePrompt(tokenizer: any, terms: string) {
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
      ids.every((id) => id < 50256) &&
      hints.length + ids.length <= 160
    )
      hints.push(...ids)
  }
  return hints.length ? [50360, ...hints, 50257, 50362] : null
}
