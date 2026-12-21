import { NextRequest, NextResponse } from 'next/server'
import { durableDiskDisabledResponse, jsonWithDurableDisk } from '@/lib/local-data/durable-disk-route'
import { analyzeHomeworkSubmission } from '@/lib/students/homework-analysis-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const blocked = durableDiskDisabledResponse()
  if (blocked) return blocked
  let body: unknown
  try {
    body = await req.json()
  } catch {
    body = null
  }
  const response = await analyzeHomeworkSubmission(body)
  if (response.status >= 200 && response.status < 300) return jsonWithDurableDisk(response.body, { status: response.status })
  return NextResponse.json(response.body, { status: response.status })
}
