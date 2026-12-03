import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

export type FixtureName = 'payslip' | 'invoice' | 'bank-statement'

const fixtures: Record<FixtureName, readonly string[]> = {
  payslip: [
    'PAYSLIP - OCTOBER 2026',
    'Employee: Ada Okafor',
    'Employee ID: VP-1042',
    'Net pay: NGN 824,500.00',
  ],
  invoice: [
    'INVOICE VP-2026-014',
    'Bill to: Lantern Labs',
    'Design services: USD 2,400.00',
    'Payment due: 18 December 2026',
  ],
  'bank-statement': [
    'BANK STATEMENT',
    'Account holder: Chidi Mensah',
    'Account number: 0042198831',
    'Closing balance: NGN 1,281,090.44',
  ],
}

export function fixtureLines(name: FixtureName): readonly string[] {
  return fixtures[name]
}

export async function buildFixturePdf(name: FixtureName): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  const page = document.addPage([612, 792])
  const font = await document.embedFont(StandardFonts.Helvetica)

  fixtures[name].forEach((text, index) => {
    page.drawText(text, {
      x: 72,
      y: 700 - index * 36,
      size: index === 0 ? 16 : 12,
      font,
      color: rgb(0.05, 0.05, 0.08),
    })
  })

  return document.save({ useObjectStreams: false })
}
