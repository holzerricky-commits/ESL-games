'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { ensureReactPdfWorker } from '@/lib/books/ensure-react-pdf-worker'

const PdfDocument = dynamic(() => import('react-pdf').then((mod) => mod.Document), { ssr: false })
const PdfPage = dynamic(() => import('react-pdf').then((mod) => mod.Page), { ssr: false })
const PDF_DOCUMENT_OPTIONS = { wasmUrl: '/wasm/' } as const

export function HomeworkPdfPreview({
  url,
  page,
  onPageCount,
}: {
  url: string
  page: number
  onPageCount: (count: number) => void
}) {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    void ensureReactPdfWorker().then(() => {
      if (!cancelled) setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!ready) return <p className="text-xs text-muted-foreground">Opening PDF…</p>

  return (
    <PdfDocument
      file={url}
      options={PDF_DOCUMENT_OPTIONS}
      loading={<p className="text-xs text-muted-foreground">Opening PDF…</p>}
      onLoadSuccess={(document) => onPageCount(document.numPages)}
    >
      <PdfPage
        pageNumber={Math.max(1, page)}
        width={420}
        renderTextLayer={false}
        renderAnnotationLayer={false}
      />
    </PdfDocument>
  )
}
