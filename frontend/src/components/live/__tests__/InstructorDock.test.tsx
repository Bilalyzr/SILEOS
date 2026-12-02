import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as liveClassesApi from '@/api/liveClasses'
import { InstructorDock } from '../InstructorDock'
import type { PollOut } from '@/api/liveClasses'

vi.mock('@/api/liveClasses', async () => {
  const actual = await vi.importActual<typeof liveClassesApi>('@/api/liveClasses')
  return {
    ...actual,
    listPolls: vi.fn(),
    activatePoll: vi.fn(),
    startRecordingIntent: vi.fn(),
    stopRecordingIntent: vi.fn(),
  }
})
vi.mock('../AttendancePanel', () => ({ AttendancePanel: () => <div>attendance</div> }))
vi.mock('../RaiseHandList', () => ({ RaiseHandList: () => null }))
vi.mock('../LiveChallengePanel', () => ({ LiveChallengePanel: () => null }))

const liveClass = {
  id: 77,
  schedule_id: null,
  course_id: 5,
  lesson_id: null,
  instructor_id: 9,
  title: 'Week 3 Live Q&A',
  description: null,
  scheduled_start: '2026-12-01T10:00:00.000Z',
  scheduled_end: '2026-12-01T11:00:00.000Z',
  timezone: 'Asia/Kolkata',
  room_name: 'room-77',
  status: 'live',
  started_at: '2026-12-01T10:00:00.000Z',
  ended_at: null,
  live_participants: 0,
  recording_video_id: null,
  recording_status: 'none',
  settings: {},
  server_ts: '2026-12-01T10:00:00.000Z',
  my_attendance: null,
  can_start: true,
  join_opens_at: null,
} as unknown as liveClassesApi.LiveClassOut

const openPoll: PollOut = {
  id: 31,
  class_id: 77,
  question: 'Which topic next?',
  options: ['Hooks', 'Context'],
  status: 'active',
  show_results: true,
  created_at: '2026-12-01T10:02:00.000Z',
  activated_at: '2026-12-01T10:02:00.000Z',
  closed_at: null,
  tallies: [0, 0],
  my_vote: null,
}

const draftPoll: PollOut = {
  ...openPoll,
  status: 'draft',
  activated_at: null,
  tallies: [0, 0],
}

// The dock opens on the People tab. Results used to be read only while the
// Polls tab was showing, so votes arriving while the instructor was on any
// other tab were invisible until they switched back.
describe('InstructorDock — poll votes', () => {
  beforeEach(() => {
    vi.mocked(liveClassesApi.listPolls).mockReset().mockResolvedValue([])
  })
  afterEach(() => cleanup())

  it('shows the open poll vote count on the Polls tab without opening that tab', async () => {
    vi.mocked(liveClassesApi.listPolls).mockResolvedValue([{ ...openPoll, tallies: [2, 1] }])

    render(<InstructorDock liveClass={liveClass} jitsiApi={null} />)

    const badge = await screen.findByTestId('polls-tab-badge')
    expect(badge).toHaveTextContent('3')
    expect(screen.queryByTestId('poll-panel')).not.toBeInTheDocument()
  })

  it('shows no badge when no poll is open', async () => {
    render(<InstructorDock liveClass={liveClass} jitsiApi={null} />)

    await waitFor(() => expect(liveClassesApi.listPolls).toHaveBeenCalled())
    expect(screen.queryByTestId('polls-tab-badge')).not.toBeInTheDocument()
  })

  it('opens the poll panel rendering the shared poll list', async () => {
    vi.mocked(liveClassesApi.listPolls).mockResolvedValue([openPoll])
    const user = userEvent.setup()

    render(<InstructorDock liveClass={liveClass} jitsiApi={null} />)
    await screen.findByTestId('polls-tab-badge')

    await user.click(screen.getByRole('tab', { name: /polls/i }))

    // The panel must render the dock's shared state (same request that feeds
    // the badge), not start a refresh loop of its own.
    expect(await screen.findByText('Which topic next?')).toBeInTheDocument()
    expect(screen.getByTestId('polls-tab-badge')).toHaveTextContent('0')
  })

  it('refreshes the displayed list right after the instructor launches a poll', async () => {
    const activatePollMock = liveClassesApi.activatePoll as unknown as ReturnType<typeof vi.fn>
    activatePollMock.mockReset().mockResolvedValue(openPoll)
    // The draft until it is launched, the open poll from the next read on.
    vi.mocked(liveClassesApi.listPolls).mockImplementation(async () =>
      liveClassesApi.activatePoll.mock.calls.length > 0 ? [openPoll] : [draftPoll])
    const user = userEvent.setup()

    render(<InstructorDock liveClass={liveClass} jitsiApi={null} />)
    await waitFor(() => expect(liveClassesApi.listPolls).toHaveBeenCalled())
    await user.click(screen.getByRole('tab', { name: /polls/i }))
    await user.click(await screen.findByRole('button', { name: 'Launch' }))

    // Live badge and Close control: the panel re-rendered from the page's
    // list without waiting for the next 10s tick.
    expect(await screen.findByRole('button', { name: 'Close' })).toBeInTheDocument()
    expect(screen.getByTestId('polls-tab-badge')).toHaveTextContent('0')
  })
})
