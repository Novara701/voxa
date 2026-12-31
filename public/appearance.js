// Apply the saved palette before the first paint, including offline pages.
function applyAppearance() {
  let mode
  try {
    mode = localStorage.getItem('voxa.theme')
  } catch {
    // Some private browsing modes disable local storage.
  }
  const dark = mode
    ? mode === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#11131e' : '#f8f9fd')
}
applyAppearance()
window.addEventListener('storage', (event) => {
  if (event.key === 'voxa.theme') applyAppearance()
})
