import type JSZip from 'jszip'

import type { Options as ScreenshotOptions } from 'html2canvas'

export async function captureScreenshot(element: HTMLElement, options?: Partial<ScreenshotOptions>) {
  const { default: capture } = await import('html2canvas')
  return capture(element, options)
}

export async function openImageArchive(blob: Blob): Promise<JSZip> {
  const { default: zip } = await import('jszip')
  return zip.loadAsync(blob)
}
