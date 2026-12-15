import 'server-only'

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib'
import { formatUsdCents } from '@/lib/students/payment-agreement'
import { formatBillingMonthLabel, formatBillingPeriodLabel } from '@/lib/students/payment-catch-up'
import { formatPayMinor } from '@/lib/students/payment-fx'
import { formatInvoiceNumberLabel } from '@/lib/students/payment-invoice'
import type { StudentPaymentInvoice } from '@/lib/types'

const PAGE_W = 595.28
const PAGE_H = 841.89
const MARGIN = 48

const INK = rgb(0.039, 0.039, 0.039) // #0a0a0a
const MUTED = rgb(0.42, 0.42, 0.45)
const FAINT = rgb(0.62, 0.62, 0.65)
const WASH = rgb(0.96, 0.96, 0.965)
const RULE = rgb(0.88, 0.88, 0.9)
const WHITE = rgb(1, 1, 1)

function invoiceTitle(invoice: StudentPaymentInvoice): string {
  if (invoice.kind === 'catch_up') {
    return formatBillingPeriodLabel(invoice.lines.map((line) => line.monthKey))
  }
  return formatBillingMonthLabel(invoice.monthKey ?? '')
}

function statusLabel(status: StudentPaymentInvoice['status']): string {
  if (status === 'paid') return 'Paid'
  if (status === 'void') return 'Void'
  return 'Sent'
}

function truncateToWidth(text: string, font: PDFFont, size: number, maxWidth: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text
  const ellipsis = '…'
  const ellipsisWidth = font.widthOfTextAtSize(ellipsis, size)
  if (ellipsisWidth >= maxWidth) return ellipsis
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    const candidate = `${text.slice(0, mid)}${ellipsis}`
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) lo = mid
    else hi = mid - 1
  }
  return `${text.slice(0, lo)}${ellipsis}`
}

/** Pack words into up to `maxLines` lines; last line truncates if needed. */
function wrapLines(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0 || maxLines <= 0) return []
  const lines: string[] = []
  let index = 0
  while (index < words.length && lines.length < maxLines) {
    let current = words[index]!
    index += 1
    while (index < words.length) {
      const next = `${current} ${words[index]}`
      if (font.widthOfTextAtSize(next, size) > maxWidth) break
      current = next
      index += 1
    }
    const isLastLine = lines.length === maxLines - 1
    const hasMore = index < words.length
    if (isLastLine && hasMore) {
      lines.push(truncateToWidth(`${current} ${words.slice(index).join(' ')}`, font, size, maxWidth))
      break
    }
    lines.push(truncateToWidth(current, font, size, maxWidth))
  }
  return lines
}

function drawRect(
  page: PDFPage,
  x: number,
  y: number,
  width: number,
  height: number,
  color: RGB,
): void {
  page.drawRectangle({ x, y, width, height, color })
}

function drawRule(page: PDFPage, x1: number, x2: number, y: number, color: RGB = RULE): void {
  page.drawLine({
    start: { x: x1, y },
    end: { x: x2, y },
    thickness: 0.75,
    color,
  })
}

function drawTextAt(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  size: number,
  font: PDFFont,
  color: RGB = INK,
): void {
  page.drawText(text, { x, y, size, font, color })
}

function drawRightText(
  page: PDFPage,
  text: string,
  right: number,
  y: number,
  size: number,
  font: PDFFont,
  color: RGB = INK,
): void {
  const width = font.widthOfTextAtSize(text, size)
  page.drawText(text, { x: right - width, y, size, font, color })
}

/** One-page A4 PDF from a frozen invoice. */
export async function renderPaymentInvoicePdf(
  invoice: StudentPaymentInvoice,
  options?: { signatureBytes?: Buffer | null; qrBytes?: Buffer | null },
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([PAGE_W, PAGE_H])
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold)

  const contentRight = PAGE_W - MARGIN
  const contentWidth = contentRight - MARGIN
  const numberLabel = formatInvoiceNumberLabel(invoice.number)
  const payAmountLabel = `${invoice.payCurrency} ${formatPayMinor(invoice.totalPayMinor)}`
  const usdTotalLabel = `$${formatUsdCents(invoice.totalUsdCents)}`
  const issuedDate = invoice.sentAt.slice(0, 10)
  const title = invoiceTitle(invoice)
  const status = statusLabel(invoice.status)

  // —— Accent bar ——
  drawRect(page, 0, PAGE_H - 6, PAGE_W, 6, INK)

  // —— Header: From (left) / INVOICE meta (right) ——
  let y = PAGE_H - 36
  drawTextAt(page, invoice.teacherName || 'Teacher', MARGIN, y, 13, fontBold, INK)
  y -= 14
  drawTextAt(
    page,
    truncateToWidth(invoice.teacherEmail || '', font, 9, contentWidth * 0.5),
    MARGIN,
    y,
    9,
    font,
    MUTED,
  )

  const metaRight = contentRight
  drawRightText(page, 'INVOICE', metaRight, PAGE_H - 36, 18, fontBold, INK)
  drawRightText(page, numberLabel, metaRight, PAGE_H - 54, 12, fontBold, INK)
  drawRightText(page, `Issued ${issuedDate}`, metaRight, PAGE_H - 68, 9, font, MUTED)

  // Status pill under issued date
  {
    const pillLabel = status.toUpperCase()
    const pillSize = 8
    const padX = 6
    const padY = 3
    const textW = fontBold.widthOfTextAtSize(pillLabel, pillSize)
    const pillW = textW + padX * 2
    const pillH = pillSize + padY * 2
    const pillX = metaRight - pillW
    const pillY = PAGE_H - 86
    const isVoid = invoice.status === 'void'
    const isPaid = invoice.status === 'paid'
    if (isPaid) {
      drawRect(page, pillX, pillY, pillW, pillH, INK)
      drawTextAt(page, pillLabel, pillX + padX, pillY + padY, pillSize, fontBold, WHITE)
    } else if (isVoid) {
      drawRect(page, pillX, pillY, pillW, pillH, WASH)
      drawTextAt(page, pillLabel, pillX + padX, pillY + padY, pillSize, fontBold, MUTED)
    } else {
      page.drawRectangle({
        x: pillX,
        y: pillY,
        width: pillW,
        height: pillH,
        borderColor: RULE,
        borderWidth: 0.9,
        color: WHITE,
      })
      drawTextAt(page, pillLabel, pillX + padX, pillY + padY, pillSize, fontBold, INK)
    }
  }

  // Divider under header
  drawRule(page, MARGIN, contentRight, PAGE_H - 100, INK)

  // —— Parties + Amount due ——
  const partiesTop = PAGE_H - 124
  drawTextAt(page, 'BILL TO', MARGIN, partiesTop, 8, fontBold, FAINT)
  drawTextAt(page, invoice.studentName, MARGIN, partiesTop - 16, 14, fontBold, INK)
  drawTextAt(page, title, MARGIN, partiesTop - 32, 10, font, MUTED)
  const classCount = invoice.coveredClassIds.length
  drawTextAt(
    page,
    `${classCount} class${classCount === 1 ? '' : 'es'}`,
    MARGIN,
    partiesTop - 46,
    9,
    font,
    MUTED,
  )

  // Amount due badge (right)
  {
    const badgeW = 188
    const badgeH = 58
    const badgeX = contentRight - badgeW
    const badgeY = partiesTop - 50
    drawRect(page, badgeX, badgeY, badgeW, badgeH, WASH)
    drawTextAt(page, 'AMOUNT DUE', badgeX + 12, badgeY + badgeH - 16, 8, fontBold, FAINT)
    const amountSize = 16
    const amountText = truncateToWidth(payAmountLabel, fontBold, amountSize, badgeW - 24)
    drawTextAt(page, amountText, badgeX + 12, badgeY + 14, amountSize, fontBold, INK)
  }

  // —— Line table ——
  const col = {
    desc: MARGIN,
    classes: MARGIN + 250,
    mins: MARGIN + 310,
    rate: MARGIN + 370,
    amount: contentRight,
  }
  const descWidth = col.classes - col.desc - 12

  let tableY = PAGE_H - 210
  const headerH = 22
  drawRect(page, MARGIN, tableY - 4, contentWidth, headerH, WASH)
  const headerTextY = tableY + 2
  drawTextAt(page, 'Description', col.desc + 8, headerTextY, 8, fontBold, MUTED)
  drawRightText(page, 'Classes', col.classes + 40, headerTextY, 8, fontBold, MUTED)
  drawRightText(page, 'Mins', col.mins + 28, headerTextY, 8, fontBold, MUTED)
  drawRightText(page, 'Rate', col.rate + 36, headerTextY, 8, fontBold, MUTED)
  drawRightText(page, 'Amount', col.amount, headerTextY, 8, fontBold, MUTED)

  tableY -= headerH + 6

  const lines = invoice.lines.length > 0 ? invoice.lines : []
  lines.forEach((line, index) => {
    const descTitle = line.title?.trim() || formatBillingMonthLabel(line.monthKey)
    const dateText = line.dateLabels.length > 0 ? line.dateLabels.join(' · ') : ''
    const dateLines = dateText ? wrapLines(dateText, font, 8, descWidth, 2) : []
    const rowHeight = 16 + (dateLines.length > 0 ? dateLines.length * 11 + 2 : 0) + 8
    const lineRate =
      typeof line.rateUsdCents === 'number' ? line.rateUsdCents : invoice.rateUsdCents
    const rateLabel = `$${formatUsdCents(lineRate)}`

    if (index % 2 === 1) {
      drawRect(page, MARGIN, tableY - rowHeight + 10, contentWidth, rowHeight, rgb(0.985, 0.985, 0.988))
    }

    const rowTop = tableY
    drawTextAt(page, truncateToWidth(descTitle, fontBold, 10, descWidth), col.desc + 8, rowTop, 10, fontBold, INK)
    drawRightText(page, String(line.classCount), col.classes + 40, rowTop, 10, font, INK)
    drawRightText(page, String(line.durationMinutes), col.mins + 28, rowTop, 10, font, INK)
    drawRightText(page, rateLabel, col.rate + 36, rowTop, 10, font, INK)
    drawRightText(page, `$${formatUsdCents(line.amountUsdCents)}`, col.amount, rowTop, 10, fontBold, INK)

    let dateY = rowTop - 12
    for (const dateLine of dateLines) {
      drawTextAt(page, dateLine, col.desc + 8, dateY, 8, font, MUTED)
      dateY -= 11
    }

    tableY -= rowHeight
    drawRule(page, MARGIN, contentRight, tableY + 6, RULE)
  })

  if (lines.length === 0) {
    drawTextAt(page, 'No line items', MARGIN + 8, tableY, 10, font, MUTED)
    tableY -= 24
  }

  // —— Totals panel ——
  tableY -= 10
  const totalsRight = contentRight
  const totalsLabelX = contentRight - 200

  drawTextAt(page, 'USD total', totalsLabelX, tableY, 10, font, MUTED)
  drawRightText(page, usdTotalLabel, totalsRight, tableY, 10, fontBold, INK)
  tableY -= 14
  drawTextAt(
    page,
    truncateToWidth(`Rate ${invoice.fxRate} on ${invoice.fxRateDate}`, font, 8, 200),
    totalsLabelX,
    tableY,
    8,
    font,
    FAINT,
  )
  tableY -= 22

  {
    const boxW = 200
    const boxH = 36
    const boxX = totalsRight - boxW
    const boxY = tableY - 8
    drawRect(page, boxX, boxY, boxW, boxH, INK)
    drawTextAt(page, 'TOTAL DUE', boxX + 12, boxY + boxH - 13, 7, fontBold, rgb(0.72, 0.72, 0.74))
    const totalText = truncateToWidth(payAmountLabel, fontBold, 13, boxW - 24)
    drawTextAt(page, totalText, boxX + 12, boxY + 10, 13, fontBold, WHITE)
    tableY = boxY - 16
  }

  // —— Payment footer ——
  const footerTop = Math.min(tableY, 200)
  drawRule(page, MARGIN, contentRight, footerTop, INK)

  let footerY = footerTop - 18
  drawTextAt(page, 'PAYMENT', MARGIN, footerY, 8, fontBold, FAINT)
  footerY -= 14
  drawTextAt(
    page,
    `Alipay note: ${numberLabel}`,
    MARGIN,
    footerY,
    10,
    fontBold,
    INK,
  )
  footerY -= 14
  drawTextAt(
    page,
    'Scan the QR to pay. Include the invoice number in the Alipay note.',
    MARGIN,
    footerY,
    8,
    font,
    MUTED,
  )

  // Signature (left, below payment copy)
  const signatureBytes = options?.signatureBytes ?? null
  if (signatureBytes) {
    try {
      const embedded =
        signatureBytes[0] === 0x89
          ? await pdf.embedPng(signatureBytes)
          : await pdf.embedJpg(signatureBytes)
      const width = 130
      const height = Math.min(48, (embedded.height / embedded.width) * width)
      const sigY = Math.max(56, footerY - height - 28)
      page.drawImage(embedded, { x: MARGIN, y: sigY, width, height })
      drawTextAt(page, invoice.teacherName, MARGIN, sigY - 12, 8, font, MUTED)
    } catch {
      // skip broken signature
    }
  } else {
    drawTextAt(page, invoice.teacherName, MARGIN, footerY - 28, 9, font, MUTED)
  }

  // QR (right)
  const qrBytes = options?.qrBytes ?? null
  const qrSize = 108
  const qrX = contentRight - qrSize
  const qrY = Math.max(52, footerTop - qrSize - 36)
  if (qrBytes) {
    try {
      const embedded =
        qrBytes[0] === 0x89 ? await pdf.embedPng(qrBytes) : await pdf.embedJpg(qrBytes)
      page.drawImage(embedded, {
        x: qrX,
        y: qrY,
        width: qrSize,
        height: qrSize,
      })
      drawRightText(page, payAmountLabel, contentRight, qrY - 12, 9, fontBold, INK)
      drawRightText(page, 'Pay with Alipay', contentRight, qrY - 24, 8, font, MUTED)
    } catch {
      drawRect(page, qrX, qrY, qrSize, qrSize, WASH)
      drawTextAt(page, 'QR unavailable', qrX + 18, qrY + qrSize / 2, 8, font, MUTED)
    }
  } else {
    drawRect(page, qrX, qrY, qrSize, qrSize, WASH)
    drawTextAt(page, 'QR missing', qrX + 28, qrY + qrSize / 2, 8, font, MUTED)
  }

  return pdf.save()
}

/** Phone-width PNG: large RMB, large QR, invoice number. */
export async function renderPaymentInvoicePhonePng(
  invoice: StudentPaymentInvoice,
  options?: { qrBytes?: Buffer | null },
): Promise<Buffer> {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas')
  const width = 780
  const height = 1200
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = '#111827'
  ctx.font = '700 28px sans-serif'
  ctx.fillText(formatInvoiceNumberLabel(invoice.number), 40, 64)

  ctx.font = '600 22px sans-serif'
  ctx.fillText(invoice.studentName, 40, 110)
  ctx.font = '400 18px sans-serif'
  ctx.fillStyle = '#4b5563'
  ctx.fillText(invoiceTitle(invoice), 40, 140)

  ctx.fillStyle = '#111827'
  ctx.font = '700 64px sans-serif'
  const payLabel = `${invoice.payCurrency} ${formatPayMinor(invoice.totalPayMinor)}`
  ctx.fillText(payLabel, 40, 240)

  ctx.font = '400 18px sans-serif'
  ctx.fillStyle = '#4b5563'
  ctx.fillText(
    `${invoice.coveredClassIds.length} class${invoice.coveredClassIds.length === 1 ? '' : 'es'} · $${formatUsdCents(invoice.totalUsdCents)} · rate ${invoice.fxRate}`,
    40,
    280,
  )

  const qrSize = 420
  const qrX = Math.round((width - qrSize) / 2)
  const qrY = 340
  let drewQr = false
  if (options?.qrBytes) {
    try {
      const img = await loadImage(options.qrBytes)
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize)
      drewQr = true
    } catch {
      drewQr = false
    }
  }
  if (!drewQr) {
    ctx.strokeStyle = '#d1d5db'
    ctx.lineWidth = 2
    ctx.strokeRect(qrX, qrY, qrSize, qrSize)
    ctx.fillStyle = '#9ca3af'
    ctx.font = '400 16px sans-serif'
    ctx.fillText('Alipay QR missing', qrX + 120, qrY + qrSize / 2)
  }

  ctx.fillStyle = '#111827'
  ctx.font = '700 28px sans-serif'
  const note = `Note: ${formatInvoiceNumberLabel(invoice.number)}`
  const noteWidth = ctx.measureText(note).width
  ctx.fillText(note, (width - noteWidth) / 2, qrY + qrSize + 48)

  ctx.font = '400 16px sans-serif'
  ctx.fillStyle = '#4b5563'
  ctx.fillText(invoice.teacherName, 40, height - 64)
  ctx.fillText(invoice.teacherEmail, 40, height - 40)

  return canvas.toBuffer('image/png')
}
