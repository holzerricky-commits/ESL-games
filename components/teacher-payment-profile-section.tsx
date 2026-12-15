'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { isTeacherPaymentProfileComplete } from '@/lib/students/payment-invoice'
import {
  fetchTeacherPaymentProfile,
  removeTeacherPaymentAsset,
  saveTeacherPaymentProfile,
  uploadTeacherPaymentAsset,
  type TeacherPaymentProfile,
} from '@/lib/students/teacher-payment-client'

const fieldClass =
  'w-full rounded-xl border border-border bg-[var(--surface-3)] px-3 py-2 text-sm tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/25 disabled:opacity-60'

export function TeacherPaymentProfileSection() {
  const [teacherProfile, setTeacherProfile] = useState<TeacherPaymentProfile>({
    name: '',
    email: '',
    signaturePath: null,
    alipayQrPath: null,
  })
  const [teacherNameText, setTeacherNameText] = useState('')
  const [teacherEmailText, setTeacherEmailText] = useState('')
  const [loaded, setLoaded] = useState(false)
  const teacherNameFocused = useRef(false)
  const teacherEmailFocused = useRef(false)

  useEffect(() => {
    let cancelled = false
    void fetchTeacherPaymentProfile().then((result) => {
      if (cancelled) return
      setLoaded(true)
      if (!result.ok) {
        toast.error(result.error ?? 'Could not load your payment profile.')
        return
      }
      setTeacherProfile(result.profile)
      if (!teacherNameFocused.current) setTeacherNameText(result.profile.name)
      if (!teacherEmailFocused.current) setTeacherEmailText(result.profile.email)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const profileComplete = isTeacherPaymentProfileComplete(teacherProfile)

  const commitTeacherProfile = async (patch: { name?: string; email?: string }) => {
    const result = await saveTeacherPaymentProfile(patch)
    if (!result.ok) {
      toast.error(result.error ?? 'Could not save.')
      setTeacherNameText(teacherProfile.name)
      setTeacherEmailText(teacherProfile.email)
      return
    }
    setTeacherProfile(result.profile)
    if (!teacherNameFocused.current) setTeacherNameText(result.profile.name)
    if (!teacherEmailFocused.current) setTeacherEmailText(result.profile.email)
  }

  const onUploadTeacherAsset = async (kind: 'signature' | 'alipay-qr', file: File | null) => {
    if (!file) return
    const result = await uploadTeacherPaymentAsset(kind, file)
    if (!result.ok) {
      toast.error(result.error ?? 'Upload failed.')
      return
    }
    setTeacherProfile(result.profile)
    toast.success(kind === 'signature' ? 'Signature saved.' : 'Alipay QR saved.')
  }

  const onRemoveTeacherAsset = async (kind: 'signature' | 'alipay-qr') => {
    const result = await removeTeacherPaymentAsset(kind)
    if (!result.ok) {
      toast.error(result.error ?? 'Remove failed.')
      return
    }
    setTeacherProfile(result.profile)
  }

  const onEnterBlur = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    event.currentTarget.blur()
  }

  return (
    <section className="ui-section">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-medium text-foreground">Your payment details</h3>
        {loaded ? (
          profileComplete ? (
            <Badge variant="secondary">Ready</Badge>
          ) : (
            <Badge variant="warning">Needed to issue</Badge>
          )
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        Name, email, signature, and Alipay QR. One profile, printed on every invoice.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:max-w-2xl">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Name on the invoice</span>
          <input
            className={fieldClass}
            value={teacherNameText}
            autoComplete="name"
            onFocus={() => {
              teacherNameFocused.current = true
            }}
            onBlur={() => {
              teacherNameFocused.current = false
              void commitTeacherProfile({ name: teacherNameText })
            }}
            onChange={(event) => setTeacherNameText(event.target.value)}
            onKeyDown={onEnterBlur}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Email</span>
          <input
            className={fieldClass}
            type="email"
            value={teacherEmailText}
            autoComplete="email"
            onFocus={() => {
              teacherEmailFocused.current = true
            }}
            onBlur={() => {
              teacherEmailFocused.current = false
              void commitTeacherProfile({ email: teacherEmailText })
            }}
            onChange={(event) => setTeacherEmailText(event.target.value)}
            onKeyDown={onEnterBlur}
          />
        </label>
        <div className="space-y-2">
          <span className="text-xs font-medium text-muted-foreground">Signature image</span>
          {teacherProfile.signaturePath ? (
            // eslint-disable-next-line @next/next/no-img-element -- local teacher asset
            <img
              src={teacherProfile.signaturePath}
              alt="Signature"
              className="h-16 w-auto rounded-lg border border-border bg-white object-contain p-1"
            />
          ) : (
            <p className="text-xs text-muted-foreground">Not uploaded yet.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  void onUploadTeacherAsset('signature', file)
                  event.target.value = ''
                }}
              />
              <span className="inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted">
                Upload
              </span>
            </label>
            {teacherProfile.signaturePath ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => void onRemoveTeacherAsset('signature')}>
                Remove
              </Button>
            ) : null}
          </div>
        </div>
        <div className="space-y-2">
          <span className="text-xs font-medium text-muted-foreground">Alipay QR</span>
          {teacherProfile.alipayQrPath ? (
            // eslint-disable-next-line @next/next/no-img-element -- local teacher asset
            <img
              src={teacherProfile.alipayQrPath}
              alt="Alipay QR"
              className="h-24 w-24 rounded-lg border border-border bg-white object-contain p-1"
            />
          ) : (
            <p className="text-xs text-muted-foreground">Not uploaded yet.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  void onUploadTeacherAsset('alipay-qr', file)
                  event.target.value = ''
                }}
              />
              <span className="inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted">
                Upload
              </span>
            </label>
            {teacherProfile.alipayQrPath ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => void onRemoveTeacherAsset('alipay-qr')}>
                Remove
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
