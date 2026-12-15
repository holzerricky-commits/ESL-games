/**
 * Whether the z-45 PDF text-select capture layer should set `pointer-events: none`
 * so events reach the z-40 spread session layer (MOVE / selection chrome).
 *
 * Active PDF text or word-pill drags keep the capture layer on so selection
 * continues even if the pointer crosses an annotation.
 */
export function shouldYieldPdfTextSelectPointer(opts: {
  draggingTextSelection: boolean
  wordDragActive: boolean
  overSelectionChrome: boolean
  annotationHit: boolean
}): boolean {
  if (opts.draggingTextSelection || opts.wordDragActive) return false
  return opts.overSelectionChrome || opts.annotationHit
}
