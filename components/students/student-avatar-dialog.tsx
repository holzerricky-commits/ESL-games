'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, Loader2, Shuffle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { resolveStudentAvatarUrl } from '@/lib/students/student-avatar-url'
import {
  STUDENT_AVATAR_DICEBEAR_STYLES,
  buildStudentAvatarDiceBearSpec,
  buildStudentAvatarDiceBearUrl,
  buildStudentAvatarLibraryGrid,
  specsEqual,
  type StudentAvatarDiceBearSpec,
  type StudentAvatarDiceBearStyle,
} from '@/lib/students/student-avatar-spec'
import { applyLibraryAvatar, uploadStudentPhoto } from '@/lib/students/student-photo-client'
import { cn } from '@/lib/utils'

type StagedAvatar =
  | { kind: 'library'; spec: StudentAvatarDiceBearSpec }
  | { kind: 'upload'; file: File; previewUrl: string }

function styleLabel(style: StudentAvatarDiceBearStyle) {
  return style
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

interface StudentAvatarDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
  studentName: string
  avatarUrl?: string | null
}

export function StudentAvatarDialog({
  open,
  onOpenChange,
  studentId,
  studentName,
  avatarUrl,
}: StudentAvatarDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const defaultSpec = useMemo(
    () => buildStudentAvatarDiceBearSpec(studentId, studentName),
    [studentId, studentName],
  )
  const currentSrc = resolveStudentAvatarUrl(studentId, avatarUrl)

  const [tab, setTab] = useState<'library' | 'upload'>('library')
  const [style, setStyle] = useState<StudentAvatarDiceBearStyle>(defaultSpec.style)
  const [shuffleKey, setShuffleKey] = useState(0)
  const [staged, setStaged] = useState<StagedAvatar | null>(null)
  const [busy, setBusy] = useState(false)
  const [previewFailed, setPreviewFailed] = useState(false)

  useEffect(() => {
    if (!open) return
    setTab('library')
    setStyle(defaultSpec.style)
    setShuffleKey(0)
    setStaged(null)
    setBusy(false)
    setPreviewFailed(false)
  }, [open, defaultSpec])

  useEffect(() => {
    return () => {
      if (staged?.kind === 'upload') URL.revokeObjectURL(staged.previewUrl)
    }
  }, [staged])

  const grid = useMemo(
    () =>
      buildStudentAvatarLibraryGrid({
        studentId,
        name: studentName,
        style,
        count: 12,
        shuffleKey,
      }),
    [studentId, studentName, style, shuffleKey],
  )

  const previewSrc = staged
    ? staged.kind === 'library'
      ? buildStudentAvatarDiceBearUrl(staged.spec, 256)
      : staged.previewUrl
    : currentSrc

  const canApply = staged != null

  function stageLibrary(spec: StudentAvatarDiceBearSpec) {
    if (staged?.kind === 'upload') URL.revokeObjectURL(staged.previewUrl)
    setStaged({ kind: 'library', spec })
    setPreviewFailed(false)
  }

  function stageUpload(file: File) {
    if (staged?.kind === 'upload') URL.revokeObjectURL(staged.previewUrl)
    setStaged({ kind: 'upload', file, previewUrl: URL.createObjectURL(file) })
    setPreviewFailed(false)
    setTab('upload')
  }

  function stageDefaultFace() {
    setStyle(defaultSpec.style)
    stageLibrary(defaultSpec)
    setTab('library')
  }

  async function handleApply() {
    if (!staged) return
    setBusy(true)
    try {
      const result =
        staged.kind === 'library'
          ? await applyLibraryAvatar(studentId, staged.spec)
          : await uploadStudentPhoto(studentId, 'avatar', staged.file)
      if (!result.ok) {
        toast.error(result.error ?? 'Could not update photo.')
        return
      }
      toast.success('Photo updated.')
      onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>Change photo</DialogTitle>
          <DialogDescription>
            Pick a face from the library or upload a photo for {studentName}.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-3">
          <div className="relative h-28 w-28 overflow-hidden rounded-full border border-border bg-muted shadow-sm sm:h-32 sm:w-32">
            {!previewFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewSrc}
                alt=""
                className="h-full w-full object-cover"
                onError={() => setPreviewFailed(true)}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
                Preview unavailable
              </div>
            )}
          </div>
          {staged ? (
            <p className="text-xs text-muted-foreground">Preview — click Apply to save</p>
          ) : (
            <p className="text-xs text-muted-foreground">Current photo</p>
          )}
        </div>

        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value === 'upload' ? 'upload' : 'library')}
          className="gap-3"
        >
          <TabsList className="w-full">
            <TabsTrigger value="library" className="flex-1" disabled={busy}>
              Library
            </TabsTrigger>
            <TabsTrigger value="upload" className="flex-1" disabled={busy}>
              Upload
            </TabsTrigger>
          </TabsList>

          <TabsContent value="library" className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {STUDENT_AVATAR_DICEBEAR_STYLES.map((item) => (
                <Button
                  key={item}
                  type="button"
                  size="sm"
                  variant={style === item ? 'default' : 'outline'}
                  className="h-7 rounded-full px-2.5 text-xs"
                  disabled={busy}
                  onClick={() => setStyle(item)}
                >
                  {styleLabel(item)}
                </Button>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {grid.map((spec) => {
                const selected =
                  staged?.kind === 'library' && specsEqual(staged.spec, spec)
                const isDefault = specsEqual(spec, defaultSpec)
                return (
                  <button
                    key={`${spec.style}-${spec.seed}-${spec.backgroundColor}`}
                    type="button"
                    disabled={busy}
                    aria-label={isDefault ? 'Default face for this student' : 'Choose this face'}
                    aria-pressed={selected}
                    className={cn(
                      'relative aspect-square overflow-hidden rounded-xl border bg-muted transition-shadow',
                      selected
                        ? 'border-foreground ring-2 ring-foreground/30'
                        : 'border-border hover:border-foreground/40',
                    )}
                    onClick={() => stageLibrary(spec)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={buildStudentAvatarDiceBearUrl(spec, 128)}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                    {isDefault ? (
                      <span className="absolute bottom-1 left-1 rounded bg-background/90 px-1 py-0.5 text-[9px] font-medium text-foreground">
                        Default
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setShuffleKey((key) => key + 1)}
              >
                <Shuffle className="h-3.5 w-3.5" aria-hidden />
                Shuffle
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={stageDefaultFace}
              >
                Use default face
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="upload" className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              tabIndex={-1}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) stageUpload(file)
              }}
            />
            <button
              type="button"
              disabled={busy}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/40 px-4 py-8 text-sm text-muted-foreground transition-colors hover:bg-muted/70"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="h-6 w-6" aria-hidden />
              <span className="font-medium text-foreground">Choose a photo</span>
              <span className="text-xs">JPG, PNG, WebP, or GIF · up to 5MB</span>
            </button>
            {staged?.kind === 'upload' ? (
              <p className="text-center text-xs text-muted-foreground">
                Selected: {staged.file.name}
              </p>
            ) : null}
          </TabsContent>
        </Tabs>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" disabled={!canApply || busy} onClick={() => void handleApply()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
