import { NextRequest, NextResponse } from 'next/server'
import {
  contentProgressMethodNotAllowed,
  getContentProgressResponse,
  postContentProgressResponse,
} from '@/lib/local-data/content-progress-disk-server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function methodNotAllowed() {
  const response = contentProgressMethodNotAllowed()
  return NextResponse.json(response.body, { status: response.status, headers: response.headers })
}

function send(response: { status: number; body: Record<string, unknown> }) {
  if (response.status >= 200 && response.status < 300) return jsonWithDurableDisk(response.body, { status: response.status })
  return NextResponse.json(response.body, { status: response.status })
}

export async function GET(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  const studentId = req.nextUrl.searchParams.has('studentId')
    ? req.nextUrl.searchParams.get('studentId')
    : null
  return send(await getContentProgressResponse({ studentId }))
}

export async function POST(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  let body: unknown
  try {
    body = await req.json()
  } catch {
    body = null
  }
  return send(await postContentProgressResponse(body))
}

export const PUT = methodNotAllowed
export const PATCH = methodNotAllowed
export const DELETE = methodNotAllowed
