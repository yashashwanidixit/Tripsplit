import { useEffect, useState } from 'react'

/**
 * A QR code for the invite link, drawn in the browser (no network request, the link never leaves the device).
 * The library is loaded only when this component is shown.
 */
export default function InviteQr({ url, tripName, size = 168 }: { url: string; tripName: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    import('qrcode')
      .then((m) => m.toDataURL(url, { width: size * 2, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#17202a', light: '#ffffff' } }))
      .then((data) => { if (live) setSrc(data) })
      .catch(() => { if (live) setSrc(null) }) // the QR code is a convenience; the link and code still work
    return () => { live = false }
  }, [url, size])

  if (!src) return <div className="qr-box" style={{ width: size, height: size }} aria-hidden />
  return (
    <figure className="qr">
      <img src={src} width={size} height={size} alt={`QR code that opens the invite link for ${tripName}`} />
      <figcaption className="small muted">Scan with a phone camera to join</figcaption>
    </figure>
  )
}
