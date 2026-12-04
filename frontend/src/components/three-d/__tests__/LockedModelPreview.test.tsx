import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AxiosError, AxiosHeaders } from 'axios'
import { LockedModelPreview } from '../LockedModelPreview'
import * as threeD from '@/api/threeD'

vi.mock('@/api/threeD', async () => {
  const actual = await vi.importActual<typeof threeD>('@/api/threeD')
  return { ...actual, threeDAPI: { ...actual.threeDAPI, requestPreview: vi.fn() } }
})
vi.mock('@/components/three-d/ModelPurchaseCard', () => ({
  ModelPurchaseCard: ({ modelId }: { modelId: number }) => (
    <div data-testid="purchase-card">purchase card for {modelId}</div>
  ),
}))

const api = threeD.threeDAPI as unknown as Record<string, ReturnType<typeof vi.fn>>

/** The tests use a 2-second teaser so expiry runs in realtime (no fake timers). */
function renderPanel({ isAuthenticated = false }: { isAuthenticated?: boolean } = {}) {
  return render(
    <MemoryRouter>
      <LockedModelPreview
        modelId={24}
        price={499}
        isAuthenticated={isAuthenticated}
        onUnlocked={vi.fn()}
        previewSeconds={2}
      />
    </MemoryRouter>,
  )
}

/** The countdown only starts once the viewer fires its load event. */
function meshLoaded() {
  const viewer = document.querySelector('model-viewer')
  expect(viewer).not.toBeNull()
  fireEvent(viewer as Element, new Event('load'))
}

describe('LockedModelPreview — the 20-second teaser', () => {
  beforeEach(() => {
    api.requestPreview.mockReset().mockResolvedValue({
      model_id: 24, preview_token: 'tok-abc', expires_in: 25,
    })
  })
  afterEach(() => cleanup())

  it('shows a loading screen first — the countdown waits for the mesh', async () => {
    renderPanel()

    expect(await screen.findByTestId('preview-loading')).toHaveTextContent('Loading the model')
    expect(screen.getByRole('timer')).toHaveTextContent('Loading model…')
    // No countdown while the mesh is still downloading.
    expect(screen.queryByText(/Free preview: \ds/)).not.toBeInTheDocument()

    meshLoaded()
    expect(await screen.findByRole('timer')).toHaveTextContent('Free preview: 2s')
    expect(api.requestPreview).toHaveBeenCalledWith(24)
    const viewer = document.querySelector('model-viewer')
    expect(viewer?.getAttribute('src')).toBe('/api/v1/three-d/models/24/file?preview_token=tok-abc')
    expect(screen.getByRole('button', { name: /buy now/i })).toBeInTheDocument()
  })

  it('a load error hands over to the purchase panel', async () => {
    renderPanel()
    await screen.findByTestId('preview-loading')
    meshLoaded()
    // The load/error listeners attach in an effect that runs after the
    // loading-phase render — firing the error before the countdown shows
    // "Free preview" races the attach and strands the component in loading.
    const timer = await screen.findByRole('timer')
    await waitFor(() => expect(timer).toHaveTextContent('Free preview'))
    const viewer = document.querySelector('model-viewer') as Element
    fireEvent(viewer, new Event('error'))

    expect(await screen.findByTestId('purchase-panel')).toBeInTheDocument()
    expect(screen.getByText('The preview ended. Buy the model to keep full 3D/AR access.')).toBeInTheDocument()
  })

  it('hands over to the purchase panel when the countdown runs out (signed in)', async () => {
    renderPanel({ isAuthenticated: true })
    await screen.findByRole('timer')
    meshLoaded()

    expect(
      await screen.findByTestId('purchase-card', {}, { timeout: 5000 }),
    ).toHaveTextContent('purchase card for 24')
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
  })

  it('shows the sign-in prompt with a restart option when the teaser expires for visitors', async () => {
    renderPanel({ isAuthenticated: false })
    await screen.findByRole('timer')
    meshLoaded()

    expect(
      await screen.findByRole('link', { name: /sign in to buy/i }, { timeout: 5000 }),
    ).toHaveAttribute('href', '/login')
    expect(screen.getByRole('button', { name: /preview again/i })).toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
  })

  it('"Preview again" issues a fresh token', async () => {
    renderPanel({ isAuthenticated: false })
    await screen.findByRole('timer')
    meshLoaded()
    await screen.findByRole('link', { name: /sign in to buy/i }, { timeout: 5000 })

    const before = api.requestPreview.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: /preview again/i }))
    await waitFor(() => expect(api.requestPreview.mock.calls.length).toBe(before + 1))
    expect(screen.getByTestId('preview-loading')).toBeInTheDocument()
  })

  it('"Buy now" skips the rest of the teaser and opens the purchase panel', async () => {
    renderPanel({ isAuthenticated: true })
    await screen.findByRole('timer')
    meshLoaded()

    fireEvent.click(screen.getByRole('button', { name: /buy now/i }))
    expect(await screen.findByTestId('purchase-card')).toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
  })

  it('falls back to the purchase panel when the preview cannot be issued', async () => {
    api.requestPreview.mockRejectedValue(
      new AxiosError('Too Many Requests', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 429,
        statusText: 'Too Many Requests',
        data: { detail: 'Too many previews. Wait a minute, then try again.' },
        headers: {},
        config: { headers: new AxiosHeaders() },
      }),
    )
    renderPanel({ isAuthenticated: false })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many previews. Wait a minute, then try again.',
    )
    expect(screen.getByRole('link', { name: /sign in to buy/i })).toBeInTheDocument()
    expect(document.querySelector('model-viewer')).toBeNull()
  })
})
