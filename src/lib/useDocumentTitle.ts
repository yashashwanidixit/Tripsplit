import { useEffect } from 'react'

const BRAND = 'Trip Split'

/** Sets the browser tab title, so screen-reader users and tab bars know which page they are on. */
export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · ${BRAND}` : BRAND
    return () => { document.title = BRAND }
  }, [title])
}
