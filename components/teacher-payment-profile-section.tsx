'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SETTINGS_FIELD_CLASS, SettingsRow } from '@/components/settings/settings-primitives'
import { isTeacherPaymentProfileComplete } from '@/lib/students/payment-invoice'
import {
  fetchTeacherPaymentProfile,
  removeTeacherPaymentAsset,
  saveTeacherPaymentProfile,
  uploadTeacherPaymentAsset,
  type TeacherPaymentProfile,
} from '@/lib/students/teacher-payment-client'

const fieldClass = SETTINGS_FIELD_CLASS

const uploadButtonClass =
  'inline-flex h-9 cursor-pointer items-center rounded-md border border-input bg-background px-4 text-sm font-medium shadow-xs transition-colors hover:bg-accent'

export function TeacherPaymentProfileSection() {
  const nameId = useId()
  const emailId = useId()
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

  const statusBadge = loaded ? (
    profileComplete ? (
      <Badge variant="secondary">Ready</Badge>
    ) : (
      <Badge variant="warning">Needed to issue</Badge>
    )
  ) : null

  return (
    <>
      <SettingsRow
        label="Payment profile"
        description="One profile, printed on every invoice."
      >
        {statusBadge}
      </SettingsRow>
      <SettingsRow label="Name on the invoice" htmlFor={nameId}>
        <input
          id={nameId}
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
      </SettingsRow>
      <SettingsRow label="Email" htmlFor={emailId}>
        <input
          id={emailId}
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
      </SettingsRow>
      <SettingsRow
        label="Signature image"
        description={teacherProfile.signaturePath ? 'Printed on every invoice.' : 'Not uploaded yet.'}
      >
        {teacherProfile.signaturePath ? (
          // eslint-disable-next-line @next/next/no-img-element -- local teacher asset
          <img
            src={teacherProfile.signaturePath}
            alt="Signature"
            className="h-12 w-auto rounded-md bg-white object-contain p-1 ring-1 ring-border"
          />
        ) : null}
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
          <span className={uploadButtonClass}>{teacherProfile.signaturePath ? 'Replace' : 'Upload'}</span>
        </label>
        {teacherProfile.signaturePath ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => void onRemoveTeacherAsset('signature')}>
            Remove
          </Button>
        ) : null}
      </SettingsRow>
      <SettingsRow
        label="Alipay QR"
        description={teacherProfile.alipayQrPath ? 'Printed on every invoice.' : 'Not uploaded yet.'}
      >
        {teacherProfile.alipayQrPath ? (
          // eslint-disable-next-line @next/next/no-img-element -- local teacher asset
          <img
            src={teacherProfile.alipayQrPath}
            alt="Alipay QR"
            className="h-16 w-16 rounded-md bg-white object-contain p-1 ring-1 ring-border"
          />
        ) : null}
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
          <span className={uploadButtonClass}>{teacherProfile.alipayQrPath ? 'Replace' : 'Upload'}</span>
        </label>
        {teacherProfile.alipayQrPath ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => void onRemoveTeacherAsset('alipay-qr')}>
            Remove
          </Button>
        ) : null}
      </SettingsRow>
    </>
  )
}
