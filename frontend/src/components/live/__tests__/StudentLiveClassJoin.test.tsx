import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import * as liveClassesApi from '@/api/liveClasses'
import StudentLiveClassJoinPage from '@/pages/student/live-class-join'
import type { PollOut } from '@/api/liveClasses'

// getLiveClass is a plain function, not a vi.fn(): the spy library re-wraps every
// promise a mock returns, and reports a rejected one as a test failure even when
// the page under test handles it.
const status = vi.hoisted(() => ({
  impl: (async () => ({})) as () => Promise<unknown>,
}))

vi.mock('@/api/liveClasses', async () => {
  const actual = await vi.importActual<typeof liveClassesApi>('@/api/liveClasses')
  return {
    ...actual,
    getLiveClass: () => status.impl(),
    requestJoinToken: vi.fn(),
    listPolls: vi.fn(),
    votePoll: vi.fn(),
  }
})
vi.mock('@/hooks/use-auth', () => ({ useAuth: () => ({ fullName: 'Test Student' }) }))
// The double forwards onContinue, so a test can actually get into the call.
vi.mock('@/components/live/DevicePrecheck', () => ({
  DevicePrecheck: ({ onContinue }: { onContinue: () => void }) => (
    <button onClick={onContinue}>Continue to class</button>
  ),
}))
vi.mock('@/components/live/JitsiStage', () => ({ JitsiStage: () => <div data-testid="call" /> }))
vi.mock('@/components/live/LiveChallengePanel', () => ({ LiveChallengePanel: () => null }))

const classWith = (state: string, recording = 'none') => async () => ({ id: 9, title: 'Loops', status: state, recording_status: recording })

const openPoll: PollOut = {
  id: 31,
  class_id: 9,
  question: 'Which loop should we trace next?',
  options: ['for', 'while'],
  status: 'active',
  show_results: true,
  created_at: '2026-12-01T10:00:00.000Z',
  activated_at: '2026-12-01T10:00:00.000Z',
  closed_at: null,
  tallies: [0, 0],
  my_vote: null,
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/student/live-classes/9/join']}>
      <Routes>
        <Route path="/student/live-classes/:id/join" element={<StudentLiveClassJoinPage />} />
        <Route path="/student/live-classes" element={<div>class list</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

/** Device check -> join token -> in the call. */
async function enterCall() {
  vi.mocked(liveClassesApi.requestJoinToken).mockResolvedValue({
    class_summary: (await classWith('live')()) as liveClassesApi.LiveClassOut,
    room_name: 'room-9',
    jitsi_url: 'https://meet.example.test',
    jwt: 'jwt',
    expires_in: 3600,
  })
  renderPage()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Continue to class' }))
  await screen.findByTestId('call')
  return user
}

describe('student join page', () => {
  beforeEach(() => { status.impl = classWith('live') })
  afterEach(() => cleanup())

  it('offers the device check for a class that is live', async () => {
    renderPage()
    expect(await screen.findByRole('button', { name: 'Continue to class' })).toBeInTheDocument()
  })

  it('shows "This class has ended" and no join button for an ended class', async () => {
    status.impl = classWith('ended')
    renderPage()
    expect(await screen.findByText('This class has ended')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Continue to class' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Watch the recording' })).not.toBeInTheDocument()
  })

  it('offers the recording when one is available', async () => {
    status.impl = classWith('ended', 'available')
    renderPage()
    expect(await screen.findByRole('button', { name: 'Watch the recording' })).toBeInTheDocument()
  })

  it('says a cancelled class was cancelled', async () => {
    status.impl = classWith('cancelled')
    renderPage()
    expect(await screen.findByText('This class was cancelled')).toBeInTheDocument()
  })

  it('still offers the device check if the class status cannot be read', async () => {
    status.impl = async () => { throw new Error('network') }
    renderPage()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue to class' })).toBeInTheDocument())
  })
})

// The learner side of polls was never mounted on this page: the panel existed
// and had student-mode branches, but nothing rendered it, so students never
// requested the class polls and the instructor's tallies stayed at zero.
describe('student join page — polls in the call', () => {
  beforeEach(() => {
    status.impl = classWith('live')
    vi.mocked(liveClassesApi.listPolls).mockReset().mockResolvedValue([])
    vi.mocked(liveClassesApi.votePoll).mockReset()
  })
  afterEach(() => cleanup())

  it('does not request polls before the learner has joined the call', async () => {
    renderPage()
    await screen.findByRole('button', { name: 'Continue to class' })
    expect(liveClassesApi.listPolls).not.toHaveBeenCalled()
  })

  it('shows the class poll panel once in the call, before the coding panel', async () => {
    vi.mocked(liveClassesApi.listPolls).mockResolvedValue([openPoll])
    await enterCall()

    const panel = await screen.findByTestId('poll-panel')
    expect(panel).toHaveTextContent('Which loop should we trace next?')
    expect(within(panel).getByText('for')).toBeInTheDocument()
    expect(within(panel).getByText('while')).toBeInTheDocument()
    // Student view: no instructor controls.
    expect(screen.queryByRole('button', { name: /new poll/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^launch$/i })).not.toBeInTheDocument()
  })

  it('submits the chosen option and records the vote', async () => {
    const voted = { ...openPoll, my_vote: 1, tallies: [0, 1] }
    // The list reflects the server record: the open poll until the vote is
    // sent, the voted poll from the next read on (however many reads happen).
    vi.mocked(liveClassesApi.listPolls).mockImplementation(async () =>
      vi.mocked(liveClassesApi.votePoll).mock.calls.length > 0 ? [voted] : [openPoll])
    vi.mocked(liveClassesApi.votePoll).mockResolvedValue(voted)
    const user = await enterCall()

    await user.click(await screen.findByText('while'))

    expect(liveClassesApi.votePoll).toHaveBeenCalledWith(9, 31, 1)
    await waitFor(() => expect(screen.getByText('Vote recorded.')).toBeInTheDocument())
    expect(screen.getByText('0 (0%)')).toBeInTheDocument()
    expect(screen.getByText('1 (100%)')).toBeInTheDocument()
  })

  it('announces an open poll above the stage until this learner has voted', async () => {
    const voted = { ...openPoll, my_vote: 0 }
    vi.mocked(liveClassesApi.listPolls).mockImplementation(async () =>
      vi.mocked(liveClassesApi.votePoll).mock.calls.length > 0 ? [voted] : [openPoll])
    vi.mocked(liveClassesApi.votePoll).mockResolvedValue(voted)
    const user = await enterCall()

    const banner = await screen.findByTestId('poll-banner')
    expect(banner).toHaveTextContent('Live poll: Which loop should we trace next?')

    await user.click(await screen.findByText('for'))
    await waitFor(() => expect(screen.queryByTestId('poll-banner')).not.toBeInTheDocument())
  })

  it('does not announce a poll the learner has already voted on', async () => {
    vi.mocked(liveClassesApi.listPolls).mockResolvedValue([{ ...openPoll, my_vote: 0, tallies: [1, 0] }])
    await enterCall()

    await screen.findByTestId('poll-panel')
    expect(screen.queryByTestId('poll-banner')).not.toBeInTheDocument()
  })

  it('shows the reason a vote was refused instead of a bare status text', async () => {
    vi.mocked(liveClassesApi.listPolls).mockResolvedValue([openPoll])
    vi.mocked(liveClassesApi.votePoll).mockRejectedValue(new Error('This poll is not currently active'))
    const user = await enterCall()

    await user.click(await screen.findByText('for'))

    expect(await screen.findByRole('alert')).toHaveTextContent('This poll is not currently active')
  })
})
