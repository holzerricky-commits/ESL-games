/** Shown when a disk replace is still locked after retries. */
export const SAVE_BUSY_MESSAGE = 'Could not save. Try again.'

function isDroppedFetch(message: string): boolean {
  return (
    /failed to fetch/i.test(message) ||
    /networkerror when attempting to fetch/i.test(message) ||
    message === 'Load failed'
  )
}

export function isBusySaveMessage(message: string): boolean {
  return (
    isDroppedFetch(message) ||
    message === SAVE_BUSY_MESSAGE ||
    message.includes('EPERM') ||
    message.includes('EBUSY') ||
    message.includes('EACCES')
  )
}
