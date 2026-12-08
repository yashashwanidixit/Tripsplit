/**
 * Turns a user-selected picture into a small square JPEG data URL for use as an avatar.
 *
 * The picture is decoded and cropped in the browser, so a multi-megabyte phone photo never leaves
 * the device. The result is a few KB, which is small enough to store directly on a Firestore document.
 */

export const AVATAR_SIZE = 128
export const MAX_INPUT_BYTES = 10 * 1024 * 1024
/** Must stay in sync with validPhoto() in firestore.rules (30000 characters). */
export const MAX_AVATAR_CHARS = 28000
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp']

export class ImageError extends Error {}

async function decode(file: File): Promise<{ source: CanvasImageSource; w: number; h: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      // 'from-image' applies the EXIF rotation so phone photos are not sideways.
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() }
    } catch {
      // fall through to the <img> path
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new ImageError('That file could not be read as a picture.'))
      el.src = url
    })
    return { source: img, w: img.naturalWidth, h: img.naturalHeight, close: () => {} }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function fileToAvatar(file: File): Promise<string> {
  if (!ALLOWED.includes(file.type)) throw new ImageError('Choose a JPG, PNG or WebP picture.')
  if (file.size > MAX_INPUT_BYTES) throw new ImageError('That picture is larger than 10 MB. Choose a smaller one.')

  const { source, w, h, close } = await decode(file)
  try {
    if (!w || !h) throw new ImageError('That file could not be read as a picture.')
    const side = Math.min(w, h) // centre-crop to a square
    const sx = (w - side) / 2
    const sy = (h - side) / 2

    const canvas = document.createElement('canvas')
    canvas.width = AVATAR_SIZE
    canvas.height = AVATAR_SIZE
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ImageError('Your browser cannot process pictures.')
    ctx.fillStyle = '#ffffff' // JPEG has no transparency
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)

    for (const q of [0.85, 0.7, 0.55, 0.4]) {
      const out = canvas.toDataURL('image/jpeg', q)
      if (out.startsWith('data:image/jpeg;base64,') && out.length <= MAX_AVATAR_CHARS) return out
    }
    throw new ImageError('That picture is too detailed to shrink. Try a different one.')
  } finally {
    close()
  }
}
