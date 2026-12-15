'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ImagePlus, Loader2, Shuffle, Trash2 } from 'lucide-react'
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
import {
  STUDENT_COVER_STYLES,
  STUDENT_COVER_STYLE_LABELS,
  buildStudentCoverLibraryGrid,
  coverLibraryItemsEqual,
  coverPresetBackgroundStyle,
  coverPresetCssGradient,
  renderLibraryCoverToFile,
  type StudentCoverLibraryItem,
  type StudentCoverQuoteItem,
  type StudentCoverStyle,
} from '@/lib/students/student-cover-library'
import { removeStudentPhoto, uploadStudentPhoto } from '@/lib/students/student-photo-client'
import { cn } from '@/lib/utils'

type StagedCover =
  | { kind: 'library'; item: StudentCoverLibraryItem }
  | { kind: 'upload'; file: File; previewUrl: string }

const DEFAULT_COVER_GRADIENT =
  'linear-gradient(135deg, color-mix(in oklab, var(--brand-yellow) 42%, var(--surface-2)), color-mix(in oklab, var(--brand-green) 28%, var(--surface-3)), color-mix(in oklab, var(--surface-4) 80%, #6b8cff))'

function quoteWashCss(item: StudentCoverQuoteItem): string {
  return coverPresetCssGradient({
    kind: 'procedural',
    id: item.id,
    label: item.label,
    style: 'soft',
    seed: item.seed,
    angleDeg: item.angleDeg,
    stops: item.stops,
  })
}

interface StudentCoverDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
  studentName: string
  coverPhotoUrl?: string | null
}

function LibraryThumb({ item }: { item: StudentCoverLibraryItem }) {
  if (item.kind === 'photo') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={item.thumbUrl} alt="" className="h-16 w-full object-cover sm:h-[4.5rem]" loading="lazy" />
    )
  }
  if (item.kind === 'quote') {
    return (
      <div
        className="flex h-16 w-full items-center justify-center px-2 sm:h-[4.5rem]"
        style={{ backgroundImage: quoteWashCss(item) }}
        aria-hidden
      >
        <span className="line-clamp-2 text-center text-[10px] font-semibold leading-snug text-foreground/90">
          “{item.text}”
        </span>
      </div>
    )
  }
  return (
    <div className="h-16 w-full sm:h-[4.5rem]" style={coverPresetBackgroundStyle(item)} aria-hidden />
  )
}

function LibraryPreview({ item }: { item: StudentCoverLibraryItem }) {
  if (item.kind === 'photo') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
    )
  }
  if (item.kind === 'quote') {
    return (
      <div
        className="flex h-full w-full flex-col items-center justify-center gap-1 px-6 text-center"
        style={{ backgroundImage: quoteWashCss(item) }}
      >
        <p className="max-w-md text-base font-semibold text-foreground/90 sm:text-lg">“{item.text}”</p>
        {item.attribution ? (
          <p className="text-xs text-muted-foreground">— {item.attribution}</p>
        ) : null}
      </div>
    )
  }
  return <div className="h-full w-full" style={coverPresetBackgroundStyle(item)} aria-hidden />
}

export function StudentCoverDialog({
  open,
  onOpenChange,
  studentId,
  studentName,
  coverPhotoUrl,
}: StudentCoverDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const currentSrc = coverPhotoUrl?.trim() || ''

  const [tab, setTab] = useState<'library' | 'upload'>('library')
  const [style, setStyle] = useState<StudentCoverStyle>('nature')
  const [shuffleKey, setShuffleKey] = useState(0)
  const [staged, setStaged] = useState<StagedCover | null>(null)
  const [busy, setBusy] = useState(false)
  const [previewFailed, setPreviewFailed] = useState(false)

  useEffect(() => {
    if (!open) return
    setTab('library')
    setStyle('nature')
    setShuffleKey(0)
    setStaged(null)
    setBusy(false)
    setPreviewFailed(false)
  }, [open])

  useEffect(() => {
    return () => {
      if (staged?.kind === 'upload') URL.revokeObjectURL(staged.previewUrl)
    }
  }, [staged])

  const grid = useMemo(
    () =>
      buildStudentCoverLibraryGrid({
        style,
        count: 12,
        shuffleKey,
      }),
    [style, shuffleKey],
  )

  const canApply = staged != null
  const canRemove = Boolean(currentSrc)

  function stageLibrary(item: StudentCoverLibraryItem) {
    if (staged?.kind === 'upload') URL.revokeObjectURL(staged.previewUrl)
    setStaged({ kind: 'library', item })
    setPreviewFailed(false)
  }

  function stageUpload(file: File) {
    if (staged?.kind === 'upload') URL.revokeObjectURL(staged.previewUrl)
    setStaged({ kind: 'upload', file, previewUrl: URL.createObjectURL(file) })
    setPreviewFailed(false)
    setTab('upload')
  }

  async function handleApply() {
    if (!staged) return
    setBusy(true)
    try {
      const file =
        staged.kind === 'library'
          ? await renderLibraryCoverToFile(staged.item, studentId)
          : staged.file
      const result = await uploadStudentPhoto(studentId, 'cover', file)
      if (!result.ok) {
        toast.error(result.error ?? 'Could not update cover.')
        return
      }
      toast.success('Cover updated.')
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update cover.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove() {
    setBusy(true)
    try {
      const result = await removeStudentPhoto(studentId, 'cover')
      if (!result.ok) {
        toast.error(result.error ?? 'Could not remove cover.')
        return
      }
      toast.success('Cover removed.')
      onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>Change cover</DialogTitle>
          <DialogDescription>
            Pick a cover from the library or upload a photo for {studentName}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <div className="relative h-28 w-full overflow-hidden rounded-xl border border-border bg-muted sm:h-32">
            {staged?.kind === 'library' ? (
              <LibraryPreview item={staged.item} />
            ) : staged?.kind === 'upload' ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={staged.previewUrl} alt="" className="h-full w-full object-cover" />
            ) : currentSrc && !previewFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentSrc}
                alt=""
                className="h-full w-full object-cover"
                onError={() => setPreviewFailed(true)}
              />
            ) : (
              <div className="h-full w-full" style={{ backgroundImage: DEFAULT_COVER_GRADIENT }} aria-hidden />
            )}
          </div>
          {staged ? (
            <p className="text-center text-xs text-muted-foreground">Preview — click Apply to save</p>
          ) : (
            <p className="text-center text-xs text-muted-foreground">
              {currentSrc ? 'Current cover' : 'Default cover'}
            </p>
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
              {STUDENT_COVER_STYLES.map((item) => (
                <Button
                  key={item}
                  type="button"
                  size="sm"
                  variant={style === item ? 'default' : 'outline'}
                  className="h-7 rounded-full px-2.5 text-xs"
                  disabled={busy}
                  onClick={() => {
                    setStyle(item)
                    setShuffleKey(0)
                  }}
                >
                  {STUDENT_COVER_STYLE_LABELS[item]}
                </Button>
              ))}
            </div>

            <div className="grid max-h-[min(22rem,50vh)] grid-cols-2 gap-2 overflow-y-auto pe-1 sm:grid-cols-3">
              {grid.map((item) => {
                const selected =
                  staged?.kind === 'library' && coverLibraryItemsEqual(staged.item, item)
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busy}
                    aria-label={item.label}
                    aria-pressed={selected}
                    className={cn(
                      'group relative overflow-hidden rounded-xl border text-left transition-shadow',
                      selected
                        ? 'border-foreground ring-2 ring-foreground/30'
                        : 'border-border hover:border-foreground/40',
                    )}
                    onClick={() => stageLibrary(item)}
                  >
                    <LibraryThumb item={item} />
                    <span className="block truncate px-2 py-1.5 text-xs font-medium text-foreground">
                      {item.label}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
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
              {style === 'nature' ? (
                <p className="text-[11px] text-muted-foreground">Photos via Unsplash</p>
              ) : null}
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
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            {canRemove ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={busy}
                onClick={() => void handleRemove()}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
                Remove cover
              </Button>
            ) : null}
          </div>
          <Button type="button" disabled={!canApply || busy} onClick={() => void handleApply()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
