import { mkdir, writeFile } from 'node:fs/promises'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const document = await PDFDocument.create()
const page = document.addPage([612, 792])
const regular = await document.embedFont(StandardFonts.Helvetica)
const bold = await document.embedFont(StandardFonts.HelveticaBold)

document.setTitle('VeilProof intentionally leaky redaction demo')
document.setSubject('Demonstrates why drawing a black rectangle is not permanent redaction')
document.setCreator('VeilProof')
document.setProducer('VeilProof demo generator')

page.drawRectangle({ x: 0, y: 0, width: 612, height: 792, color: rgb(0.97, 0.96, 0.98) })
page.drawText('CONFIDENTIAL / PAYSLIP', { x: 54, y: 718, size: 11, font: bold, color: rgb(0.34, 0.22, 0.43) })
page.drawText('October 2026', { x: 54, y: 678, size: 28, font: bold, color: rgb(0.09, 0.07, 0.11) })
page.drawLine({ start: { x: 54, y: 655 }, end: { x: 558, y: 655 }, thickness: 1, color: rgb(0.75, 0.71, 0.78) })

const rows = [
  ['Employee', 'Ada Okafor'],
  ['Employee ID', 'VP-1042'],
  ['Department', 'Forensic Systems'],
  ['Gross pay', 'NGN 950,000.00'],
  ['Bank account', '0042198831'],
  ['Net pay', 'NGN 824,500.00'],
]

rows.forEach(([label, value], index) => {
  const y = 602 - index * 54
  page.drawText(label.toUpperCase(), { x: 54, y: y + 18, size: 8, font: bold, color: rgb(0.46, 0.42, 0.49) })
  page.drawText(value, { x: 220, y, size: 14, font: regular, color: rgb(0.08, 0.07, 0.09) })
})

// Intentionally unsafe: the text remains in the content stream under this rectangle.
page.drawRectangle({ x: 210, y: 376, width: 150, height: 24, color: rgb(0.02, 0.02, 0.025) })

page.drawRectangle({ x: 54, y: 142, width: 504, height: 92, color: rgb(0.94, 0.90, 0.96), borderColor: rgb(0.57, 0.38, 0.68), borderWidth: 1 })
page.drawText('THIS REDACTION IS FAKE', { x: 72, y: 202, size: 12, font: bold, color: rgb(0.38, 0.18, 0.48) })
page.drawText('Select all text and copy it. The covered bank account is still present.', { x: 72, y: 178, size: 11, font: regular, color: rgb(0.18, 0.14, 0.21) })
page.drawText('VeilProof rebuilds the PDF so the hidden value is actually gone.', { x: 72, y: 160, size: 11, font: regular, color: rgb(0.18, 0.14, 0.21) })

await mkdir(new URL('../demo/', import.meta.url), { recursive: true })
await writeFile(new URL('../demo/leaky-redaction.pdf', import.meta.url), await document.save({ useObjectStreams: false }))
