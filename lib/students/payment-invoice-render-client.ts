import type { StudentPaymentInvoiceView } from '@/lib/students/types'

/** Payload the invoice-render API accepts from a Payments view. */
export function invoiceRenderPayload(invoice: StudentPaymentInvoiceView) {
  return {
    number: invoice.number,
    status: invoice.status,
    kind: invoice.kind,
    monthKey: invoice.monthKey,
    studentName: invoice.studentName,
    teacherName: invoice.teacherName,
    teacherEmail: invoice.teacherEmail,
    payCurrency: invoice.payCurrency,
    rateUsdCents: invoice.rateUsdCents,
    totalUsdCents: invoice.totalUsdCents,
    totalPayMinor: invoice.totalPayMinor,
    fxRate: invoice.fxRate,
    fxRateDate: invoice.fxRateDate,
    sentAt: invoice.sentAt,
    coveredClassIds: invoice.coveredClassIds,
    lines: invoice.lines.map((line) => ({
      monthKey: line.monthKey,
      durationMinutes: line.durationMinutes,
      classCount: line.classCount,
      amountUsdCents: line.amountUsdCents,
      rateUsdCents: line.rateUsdCents,
      dateLabels: line.dateLabels,
      ...(line.title ? { title: line.title } : {}),
    })),
    signatureAssetPath: invoice.signatureAssetPath,
    alipayQrAssetPath: invoice.alipayQrAssetPath,
    paidAt: invoice.paidAt,
    amountReceivedMinor: invoice.amountReceivedMinor,
    voidedAt: invoice.voidedAt,
  }
}

export async function fetchInvoiceArtifactBlob(
  invoice: StudentPaymentInvoiceView,
  format: 'pdf' | 'png',
): Promise<{ ok: true; blob: Blob } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/local-data/invoice-render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        format,
        invoice: invoiceRenderPayload(invoice),
      }),
    })
    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as { error?: string }
      return { ok: false, error: payload.error ?? 'Could not build the file.' }
    }
    return { ok: true, blob: await res.blob() }
  } catch {
    return { ok: false, error: 'Could not build the file.' }
  }
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}
