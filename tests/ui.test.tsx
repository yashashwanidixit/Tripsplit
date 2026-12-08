import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Avatar, AvatarStack, BalanceChip, ConfirmProvider, Empty, ErrorBox, Modal, ToastProvider, TripCover, useConfirm, useToast } from '../src/components/ui'
import ErrorBoundary from '../src/components/ErrorBoundary'
import NotFound from '../src/pages/NotFound'
import InviteQr from '../src/components/InviteQr'
import { inviteMessage, inviteUrl, looksLikeJoinCode } from '../src/lib/invite'

describe('Avatar', () => {
  it('draws the initial with CSS, so screen readers and voice control never see a stray letter', () => {
    const { container } = render(<Avatar name="Neha" />)
    const el = container.querySelector('.avatar')!
    expect(el).toHaveAttribute('data-letter', 'N')
    expect(el).toHaveAttribute('aria-hidden', 'true')
    expect(el.textContent).toBe('')
  })

  it('shows the photo instead of a letter when there is one', () => {
    const { container } = render(<Avatar name="Neha" photo="data:image/jpeg;base64,AAAA" />)
    expect(container.querySelector('img')).toHaveAttribute('src', 'data:image/jpeg;base64,AAAA')
    expect(container.querySelector('.avatar')).not.toHaveAttribute('data-letter')
  })

  it('falls back to a question mark for an empty name', () => {
    const { container } = render(<Avatar name="  " />)
    expect(container.querySelector('.avatar')).toHaveAttribute('data-letter', '?')
  })

  it('stack shows a "+N" counter for the people beyond the limit', () => {
    const people = ['A', 'B', 'C', 'D', 'E', 'F'].map((name) => ({ name }))
    render(<AvatarStack people={people} max={4} />)
    expect(screen.getByLabelText('6 people')).toBeInTheDocument()
    expect(screen.getByText('+2')).toBeInTheDocument()
  })
})

describe('BalanceChip', () => {
  it('says what you get, what you owe, or that you are settled up', () => {
    const { rerender } = render(<BalanceChip minor={787091} currency="INR" />)
    expect(screen.getByText(/You get/)).toHaveTextContent('₹7,870.91')
    rerender(<BalanceChip minor={-250000} currency="INR" />)
    expect(screen.getByText(/You owe/)).toHaveTextContent('₹2,500.00')
    rerender(<BalanceChip minor={0} currency="INR" />)
    expect(screen.getByText('Settled up')).toBeInTheDocument()
  })
})

describe('small display components', () => {
  it('TripCover shows the first letter of the trip name', () => {
    render(<TripCover name="rajasthan" />)
    expect(screen.getByText('R')).toBeInTheDocument()
  })

  it('Empty renders a heading and an optional hint and action', () => {
    render(<Empty title="Nothing here" hint="Add the first one"><button>Add</button></Empty>)
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument()
    expect(screen.getByText('Add the first one')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  })

  it('ErrorBox announces the error and offers a retry', async () => {
    const retry = vi.fn()
    render(<ErrorBox error="Could not load" onRetry={retry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load')
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(retry).toHaveBeenCalledOnce()
  })
})

describe('Modal', () => {
  function Harness({ onClose }: { onClose: () => void }) {
    return (
      <>
        <button>outside</button>
        <Modal title="Edit thing" onClose={onClose}>
          <input aria-label="first field" data-autofocus />
          <button>Save</button>
        </Modal>
      </>
    )
  }

  it('is a labelled dialog, and focuses the field marked data-autofocus', () => {
    render(<Harness onClose={() => {}} />)
    const dialog = screen.getByRole('dialog', { name: 'Edit thing' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByLabelText('first field')).toHaveFocus()
  })

  it('closes on Escape and on the close button', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    render(<Harness onClose={() => {}} />)
    const dialog = screen.getByRole('dialog')
    for (let i = 0; i < 8; i++) {
      await userEvent.tab()
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
    for (let i = 0; i < 8; i++) {
      await userEvent.tab({ shift: true })
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
  })

  it('gives focus back to the element that opened it, and releases the page scroll lock', () => {
    function Opener() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          {open && <Modal title="T" onClose={() => setOpen(false)}><button>inner</button></Modal>}
        </>
      )
    }
    render(<Opener />)
    const opener = screen.getByRole('button', { name: 'open' })
    opener.focus()
    opener.click()
    return screen.findByRole('dialog').then(async () => {
      expect(document.body.style.overflow).toBe('hidden')
      await userEvent.keyboard('{Escape}')
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.body.style.overflow).toBe('')
      expect(opener).toHaveFocus()
    })
  })
})

describe('confirm dialog and toasts', () => {
  function Ask({ onResult }: { onResult: (v: boolean) => void }) {
    const confirm = useConfirm()
    return <button onClick={async () => onResult(await confirm({ title: 'Delete it?', body: 'This cannot be undone.', confirmLabel: 'Delete', danger: true }))}>ask</button>
  }

  it('resolves true on confirm and false on cancel', async () => {
    const results: boolean[] = []
    render(<ToastProvider><ConfirmProvider><Ask onResult={(v) => results.push(v)} /></ConfirmProvider></ToastProvider>)

    await userEvent.click(screen.getByRole('button', { name: 'ask' }))
    const dlg = screen.getByRole('dialog', { name: 'Delete it?' })
    expect(within(dlg).getByText('This cannot be undone.')).toBeInTheDocument()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Delete' }))

    await userEvent.click(screen.getByRole('button', { name: 'ask' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))

    await userEvent.click(screen.getByRole('button', { name: 'ask' }))
    await userEvent.keyboard('{Escape}')
    expect(results).toEqual([true, false, false])
  })

  it('shows a toast as a polite status message', async () => {
    function Notify() {
      const toast = useToast()
      return <button onClick={() => toast('Saved')}>go</button>
    }
    render(<ToastProvider><Notify /></ToastProvider>)
    await userEvent.click(screen.getByRole('button', { name: 'go' }))
    expect(screen.getByRole('status')).toHaveTextContent('Saved')
  })
})

describe('ErrorBoundary', () => {
  it('shows a recovery screen instead of a blank page when a component crashes', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    function Boom(): never { throw new Error('kaboom') }
    render(<ErrorBoundary><Boom /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument()
    spy.mockRestore()
  })

  it('renders its children when nothing is wrong', () => {
    render(<ErrorBoundary><p>fine</p></ErrorBoundary>)
    expect(screen.getByText('fine')).toBeInTheDocument()
  })
})

describe('NotFound page', () => {
  it('explains and links home, and sets the page title', () => {
    render(<MemoryRouter><NotFound /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'This page does not exist' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to home' })).toHaveAttribute('href', '/')
    expect(document.title).toBe('Page not found · Trip Split')
  })
})

describe('invite links and QR code', () => {
  it('builds one canonical link and message', () => {
    expect(inviteUrl('https://x.web.app/', ' k7m2qx ')).toBe('https://x.web.app/join/K7M2QX')
    expect(inviteMessage('Goa', 'https://x/join/ABC234', 'ABC234')).toBe('Join our trip "Goa" on Trip Split: https://x/join/ABC234 (code ABC234)')
  })

  it('accepts real join codes and rejects typos with look-alike characters', () => {
    for (const ok of ['K7M2QX', 'abc234', ' ZZZZZZ ']) expect(looksLikeJoinCode(ok)).toBe(true)
    for (const bad of ['', 'ABC', 'O0I1AB', 'has space', 'WAYTOOLONGCODE1']) expect(looksLikeJoinCode(bad)).toBe(false)
  })

  it('renders an accessible QR image for the link (drawn locally, no network)', async () => {
    render(<InviteQr url="https://x.web.app/join/ABC234" tripName="Goa" />)
    const img = await screen.findByRole('img', { name: /QR code that opens the invite link for Goa/ })
    expect(img.getAttribute('src')).toMatch(/^data:image\/png;base64,/)
  })
})
