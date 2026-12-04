'use client'

import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  applyBackupPayloadAsync,
  downloadBackupJsonAsync,
  validateBackupPayload,
} from '@/lib/local-data-backup'

export function LocalDataBackupCard() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [pendingJson, setPendingJson] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const handlePickFile = () => inputRef.current?.click()

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : ''
      let data: unknown
      try {
        data = JSON.parse(text) as unknown
      } catch {
        toast.error('That file is not valid JSON.')
        return
      }
      const parsed = validateBackupPayload(data)
      if (!parsed) {
        toast.error('That file is not a valid ESL backup JSON.')
        return
      }
      setPendingJson(text)
      setConfirmOpen(true)
    }
    reader.onerror = () => toast.error('Could not read the file.')
    reader.readAsText(file, 'utf-8')
  }

  const handleConfirmRestore = async () => {
    if (!pendingJson) {
      setConfirmOpen(false)
      return
    }
    try {
      const data = JSON.parse(pendingJson) as unknown
      const payload = validateBackupPayload(data)
      if (!payload) {
        toast.error('Invalid backup.')
        setConfirmOpen(false)
        setPendingJson(null)
        return
      }
      const { keysWritten, diskStudentRecords } = await applyBackupPayloadAsync(payload)
      if (diskStudentRecords.attempted && !diskStudentRecords.ok) {
        toast.error(
          diskStudentRecords.error ??
            'Browser data was written, but student records could not be saved to disk. Fix the local save error and restore again before reloading.',
        )
        setConfirmOpen(false)
        setPendingJson(null)
        return
      }
      toast.success(`Restored ${keysWritten} storage keys. Reloading…`)
      setConfirmOpen(false)
      setPendingJson(null)
      window.setTimeout(() => {
        window.location.reload()
      }, 600)
    } catch {
      toast.error('Could not parse backup.')
      setConfirmOpen(false)
      setPendingJson(null)
    }
  }

  return (
    <>
      <section className="ui-section">
        <h3 className="text-sm font-medium text-foreground">Data backup</h3>
        <p className="text-sm text-muted-foreground">
          Export before clearing browser data or switching machines. Includes vault pictures.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={() => {
              void downloadBackupJsonAsync().then((payload) => {
                const n = Object.keys(payload.localStorage).length
                toast.success(`Downloaded backup (${n} keys).`)
              })
            }}
          >
            <Download className="h-4 w-4" />
            Download JSON
          </Button>
          <Button type="button" variant="outline" onClick={handlePickFile}>
            <Upload className="h-4 w-4" />
            Restore…
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      </section>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore local data?</AlertDialogTitle>
            <AlertDialogDescription>
              This writes all keys from the backup into this browser&apos;s localStorage and reloads the page.
              Keys in the backup overwrite current values; other <code className="text-xs">esl_*</code> keys
              not in the file are left unchanged.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setPendingJson(null)
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRestore}>Restore and reload</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
