import { NextRequest, NextResponse } from 'next/server'
import {
  getHomeworkResponse,
  homeworkMethodNotAllowed,
  postHomeworkResponse,
} from '@/lib/local-data/homework-disk-server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function methodNotAllowed() {
  const response = homeworkMethodNotAllowed()
  return NextResponse.json(response.body, { status: response.status, headers: response.headers })
}

function send(response: { status: number; body: Record<string, unknown> }) {
  if (response.status >= 200 && response.status < 300) return jsonWithDurableDisk(response.body, { status: response.status })
  return NextResponse.json(response.body, { status: response.status })
}

export async function GET() {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  return send(await getHomeworkResponse())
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
  return send(await postHomeworkResponse(body))
}

export const PUT = methodNotAllowed
export const PATCH = methodNotAllowed
export const DELETE = methodNotAllowed
