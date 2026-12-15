import { getStudents, saveStudent } from '@/lib/storage'
import type { StudentAvatarDiceBearSpec } from '@/lib/students/student-avatar-spec'
import { STUDENT_LOCAL_DATA_CHANGED_EVENT } from '@/lib/students/selectors'
import type { StudentPhotoKind } from '@/lib/students/student-photo-spec'

export interface StudentPhotoMutationResult {
  ok: boolean
  avatarUrl?: string
  coverPhotoUrl?: string
  error?: string
}

const AVATAR_MAX_EDGE = 512

/** Draw the file to a canvas and export PNG (avatar uploads always go to disk as PNG). */
async function fileToPngBlob(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, AVATAR_MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not prepare image.')
    ctx.drawImage(bitmap, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((next) => resolve(next), 'image/png')
    })
    if (!blob) throw new Error('Could not encode image.')
    return blob
  } finally {
    bitmap.close()
  }
}

function applyPhotoFieldsToStudent(
  studentId: string,
  fields: { avatarUrl?: string; coverPhotoUrl?: string; clearCover?: boolean },
): void {
  const students = getStudents()
  const student = students.find((s) => s.id === studentId)
  if (!student) return

  const next = {
    ...student,
    updatedAt: new Date().toISOString(),
  }
  if (fields.avatarUrl) {
    next.avatarUrl = fields.avatarUrl
  }
  if (fields.clearCover) {
    delete next.coverPhotoUrl
  } else if (fields.coverPhotoUrl) {
    next.coverPhotoUrl = fields.coverPhotoUrl
  }

  saveStudent(next)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STUDENT_LOCAL_DATA_CHANGED_EVENT, { detail: { studentId } }))
  }
}

export async function uploadStudentPhoto(
  studentId: string,
  kind: StudentPhotoKind,
  file: File,
): Promise<StudentPhotoMutationResult> {
  try {
    const form = new FormData()
    form.set('studentId', studentId)
    form.set('kind', kind)

    if (kind === 'avatar') {
      const png = await fileToPngBlob(file)
      form.set('file', new File([png], `${studentId}.png`, { type: 'image/png' }))
    } else {
      form.set('file', file)
    }

    const res = await fetch('/api/local-data/student-photo', { method: 'POST', body: form })
    const payload = (await res.json()) as {
      ok?: boolean
      avatarUrl?: string
      coverPhotoUrl?: string
      error?: string
    }
    if (!res.ok || !payload.ok) {
      return { ok: false, error: payload.error ?? 'Upload failed.' }
    }

    applyPhotoFieldsToStudent(studentId, {
      avatarUrl: payload.avatarUrl,
      coverPhotoUrl: payload.coverPhotoUrl,
      clearCover: kind === 'cover' ? false : undefined,
    })

    return {
      ok: true,
      avatarUrl: payload.avatarUrl,
      coverPhotoUrl: payload.coverPhotoUrl,
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Upload failed.',
    }
  }
}

export async function applyLibraryAvatar(
  studentId: string,
  spec: StudentAvatarDiceBearSpec,
): Promise<StudentPhotoMutationResult> {
  try {
    const res = await fetch('/api/local-data/student-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId,
        source: 'library',
        style: spec.style,
        seed: spec.seed,
        backgroundColor: spec.backgroundColor,
      }),
    })
    const payload = (await res.json()) as {
      ok?: boolean
      avatarUrl?: string
      coverPhotoUrl?: string
      error?: string
    }
    if (!res.ok || !payload.ok) {
      return { ok: false, error: payload.error ?? 'Could not apply avatar.' }
    }

    applyPhotoFieldsToStudent(studentId, {
      avatarUrl: payload.avatarUrl,
      coverPhotoUrl: payload.coverPhotoUrl,
    })

    return {
      ok: true,
      avatarUrl: payload.avatarUrl,
      coverPhotoUrl: payload.coverPhotoUrl,
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Could not apply avatar.',
    }
  }
}

export async function removeStudentPhoto(
  studentId: string,
  kind: StudentPhotoKind,
): Promise<StudentPhotoMutationResult> {
  try {
    const res = await fetch(
      `/api/local-data/student-photo?studentId=${encodeURIComponent(studentId)}&kind=${kind}`,
      { method: 'DELETE' },
    )
    const payload = (await res.json()) as {
      ok?: boolean
      avatarUrl?: string
      coverPhotoUrl?: string
      error?: string
    }
    if (!res.ok || !payload.ok) {
      return { ok: false, error: payload.error ?? 'Could not remove photo.' }
    }

    applyPhotoFieldsToStudent(studentId, {
      avatarUrl: payload.avatarUrl,
      coverPhotoUrl: payload.coverPhotoUrl,
      clearCover: kind === 'cover',
    })

    return {
      ok: true,
      avatarUrl: payload.avatarUrl,
      coverPhotoUrl: payload.coverPhotoUrl,
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Could not remove photo.',
    }
  }
}
