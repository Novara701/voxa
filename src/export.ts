import { download, type Entry } from './storage'
export async function exportText(e: Entry, format: string) {
  const name = e.title + '.' + format.toLowerCase()
  if (format === 'TXT')
    return download(
      new Blob([e.transcript], { type: 'text/plain;charset=utf-8' }),
      name,
    )
  if (format === 'DOCX') {
    const { Document, Packer, Paragraph, HeadingLevel } = await import('docx')
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ text: e.title, heading: HeadingLevel.TITLE }),
            ...e.transcript.split('\n').map((text) => new Paragraph({ text })),
          ],
        },
      ],
    })
    return download(await Packer.toBlob(doc), name)
  }
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const font = await (await fetch('/regular.ttf')).arrayBuffer()
  let bytes = ''
  const u = new Uint8Array(font)
  for (let i = 0; i < u.length; i += 8192)
    bytes += String.fromCharCode(...u.subarray(i, i + 8192))
  pdf.addFileToVFS('regular.ttf', btoa(bytes))
  pdf.addFont('regular.ttf', 'Voxa', 'normal')
  pdf.setFont('Voxa')
  let y = 62
  for (const [s, pt] of [
    [e.title, 19],
    [e.transcript, 11],
  ] as const) {
    pdf.setFontSize(pt)
    for (const line of pdf.splitTextToSize(s, 475)) {
      if (y > 780) {
        pdf.addPage()
        y = 62
      }
      pdf.text(line, 60, y)
      y += pt * 1.55
    }
    y += 14
  }
  download(pdf.output('blob'), name)
}
