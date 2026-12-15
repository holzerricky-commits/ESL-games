'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import {
  clearPracticeSheetResult,
  deletePracticeSheet,
  getPracticeSheetResult,
  getPracticeSheets,
  hydratePracticeSheetsFromDisk,
  isPracticeSheetsHydrated,
  markPracticeSheetItem,
  savePracticeSheet,
  savePracticeSheetResult,
  subscribePracticeSheets,
  EMPTY_PRACTICE_SHEETS,
} from '@/lib/practice-sheets/disk-client'
import type { PracticeItemResult, PracticeSheet, PracticeSheetResult } from '@/lib/practice-sheets/types'

function onPersistError(message: string): void {
  toast.error(message)
}

export function usePracticeSheets() {
  const hydrated = useSyncExternalStore(
    subscribePracticeSheets,
    isPracticeSheetsHydrated,
    () => false,
  )
  const sheets = useSyncExternalStore(subscribePracticeSheets, getPracticeSheets, () => EMPTY_PRACTICE_SHEETS)

  useEffect(() => {
    void hydratePracticeSheetsFromDisk()
  }, [])

  const saveSheet = useCallback((sheet: PracticeSheet): PracticeSheet | null => {
    return savePracticeSheet(sheet, onPersistError)
  }, [])

  const removeSheet = useCallback((sheetId: string): boolean => {
    return deletePracticeSheet(sheetId, onPersistError)
  }, [])

  const getResult = useCallback((studentId: string, sheetId: string): PracticeSheetResult | null => {
    return getPracticeSheetResult(studentId, sheetId)
  }, [])

  const saveResult = useCallback(
    (studentId: string, result: PracticeSheetResult): PracticeSheetResult | null => {
      return savePracticeSheetResult(studentId, result, onPersistError)
    },
    [],
  )

  const markItem = useCallback(
    (
      studentId: string,
      sheetId: string,
      itemId: string,
      mark: PracticeItemResult,
    ): PracticeSheetResult | null => {
      return markPracticeSheetItem(studentId, sheetId, itemId, mark, onPersistError)
    },
    [],
  )

  const clearResult = useCallback((studentId: string, sheetId: string): boolean => {
    return clearPracticeSheetResult(studentId, sheetId, onPersistError)
  }, [])

  return {
    hydrated,
    sheets,
    saveSheet,
    removeSheet,
    getResult,
    saveResult,
    markItem,
    clearResult,
  }
}
