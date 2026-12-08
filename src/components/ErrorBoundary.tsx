import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State { error: Error | null }

/**
 * Catches an unexpected crash while rendering and shows a recovery screen instead of a blank page.
 * Trip data is stored on the server, so reloading never loses anything that was already saved.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unexpected error', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main id="main" className="container" style={{ maxWidth: 520, paddingTop: 64 }}>
        <div className="card stack" role="alert">
          <h1 style={{ fontSize: '1.3rem' }}>Something went wrong</h1>
          <p className="muted">
            The page hit an unexpected problem. Anything you already saved is safe. Reload to continue.
          </p>
          <div className="row wrap">
            <button className="btn" onClick={() => window.location.reload()}>Reload the page</button>
            <a className="btn ghost" href="/">Go to home</a>
          </div>
        </div>
      </main>
    )
  }
}
