/**
 * A finished strip-swap download may update the card only while it still shows
 * the picture the click started from. A photo dropped during the download stays.
 */
export function pictureChoiceMayReplace(beforeUrl: string, currentUrl: string | null | undefined): boolean {
  return (currentUrl ?? '') === beforeUrl
}
