import { NextRequest, NextResponse } from 'next/server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'
import {
  exportHomeworkFilesBackup,
  readHomeworkFileResponse,
  restoreHomeworkFilesBackup,
  saveUploadedHomeworkFile,
} from '@/lib/local-data/homework-files-disk-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function send(response: { status: number; body: Record<string, unknown> }) {
  if (response.status >= 200 && response.status < 300) return jsonWithDurableDisk(response.body, { status: response.status })
  return NextResponse.json(response.body, { status: response.status })
}

export async function GET(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  const studentId = req.nextUrl.searchParams.get('studentId') ?? ''
  const assignmentId = req.nextUrl.searchParams.get('assignmentId') ?? ''
  const submissionId = req.nextUrl.searchParams.get('submissionId') ?? ''
  const fileId = req.nextUrl.searchParams.get('fileId') ?? ''
  if (!fileId) {
    const backup = await exportHomeworkFilesBackup()
    return jsonWithDurableDisk({ ok: true, byStudent: backup.byStudent })
  }
  const found = await readHomeworkFileResponse({ studentId, assignmentId, submissionId, fileId })
  if (!found.bytes || !found.mime) {
    return NextResponse.json(found.body ?? { ok: false, error: 'File not found.' }, { status: found.status })
  }
  return new NextResponse(new Uint8Array(found.bytes), {
    headers: {
      'Content-Type': found.mime,
      'Cache-Control': 'private, max-age=3600',
    },
  })
}

export async function POST(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  const contentType = req.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    let body: unknown
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ ok: false, error: 'Invalid homework file backup.' }, { status: 400 })
    }
    const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : null
    if (!record || record.action !== 'restore') {
      return NextResponse.json({ ok: false, error: 'Invalid homework file backup.' }, { status: 400 })
    }
    const result = await restoreHomeworkFilesBackup(record.backup ?? record)
    return jsonWithDurableDisk({ ok: true, ...result })
  }

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid form data.' }, { status: 400 })
  }
  const studentId = form.get('studentId')
  const assignmentId = form.get('assignmentId')
  const submissionId = form.get('submissionId')
  const file = form.get('file')
  if (typeof studentId !== 'string' || typeof assignmentId !== 'string') {
    return NextResponse.json({ ok: false, error: 'Invalid homework upload.' }, { status: 400 })
  }
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ ok: false, error: 'Missing or empty file.' }, { status: 400 })
  }
  const saved = await saveUploadedHomeworkFile({
    studentId,
    assignmentId,
    submissionId: typeof submissionId === 'string' && submissionId.trim() ? submissionId : undefined,
    originalName: file instanceof File ? file.name : 'homework',
    mime: file.type || '',
    bytes: new Uint8Array(await file.arrayBuffer()),
  })
  return send(saved)
}
