import React from 'react'
import { SiteDownPage } from '@/pages/status'

interface AppErrorBoundaryProps {
  children: React.ReactNode
  /**
   * Changing this value clears the caught error. Pass the current route so
   * navigating away from a page that threw recovers without a reload.
   */
  resetKey?: string
}

interface AppErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

/**
 * Checks whether the error is a network / connection issue that warrants
 * showing the "server down" page instead of a generic error card.
 */
export function isNetworkError(error: Error): boolean {
  const msg = error?.message?.toLowerCase() ?? ''
  // Common network / connection failure patterns
  return (
    msg.includes('network error') ||
    msg.includes('network request failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('net::err_') ||
    msg.includes('err_network') ||
    msg.includes('err_connection') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('err_name_not_resolved') ||
    msg.includes('err_connection_refused') ||
    msg.includes('err_connection_reset') ||
    msg.includes('err_timed_out') ||
    msg.includes('socket hang up') ||
    msg.includes('econnrefused') ||
    msg.includes('econnreset') ||
    msg.includes('unable to connect') ||
    msg.includes('server is down') ||
    msg.includes('service unavailable') ||
    msg.includes('502') ||
    msg.includes('503')
  )
}

/**
 * A deploy replaced the JS chunks while this tab was open: the in-memory app
 * still requests the old hashed filenames, the server answers with the HTML
 * fallback, and the browser rejects the module. The server is fine — one
 * reload pulls the new shell and fixes it. Detected and self-healed below.
 */
const STALE_CHUNK_RE = /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module/i
const STALE_RELOADED_KEY = 'sf.stale-chunk-reloaded'

export function isStaleChunkError(error: Error): boolean {
  return STALE_CHUNK_RE.test(error?.message ?? '')
}

/**
 * App-wide error boundary. A render-time crash shows the SILEOS site-down page
 * (never a blank screen): network failures reconnect on their own, anything else
 * offers "Reload Workspace".
 */
export class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  constructor(props: AppErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Unhandled render error:', error, info?.componentStack)
    // A deploy replaced the JS chunks while this tab was open: one reload pulls the new
    // shell. The session flag prevents a loop if the new build is itself unreachable.
    if (isStaleChunkError(error) && !sessionStorage.getItem(STALE_RELOADED_KEY)) {
      sessionStorage.setItem(STALE_RELOADED_KEY, '1')
      window.location.reload()
    }
  }

  componentDidUpdate(prev: AppErrorBoundaryProps) {
    if (this.state.hasError && prev.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null })
    }
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null })
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) return this.props.children
    const error = this.state.error
    const stale = error != null && isStaleChunkError(error)
    if (!stale && error != null && isNetworkError(error)) {
      return <SiteDownPage mode="outage" healthUrl="/health" onRetry={this.handleReload} />
    }
    return <SiteDownPage mode="unexpected-error" onRetry={this.handleReload} />
  }
}

export default AppErrorBoundary
