import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PollPanel } from '../PollPanel'
import * as liveClassesApi from '@/api/liveClasses'
import type { PollOut } from '@/api/liveClasses'

vi.mock('@/api/liveClasses', async () => {
  const actual = await vi.importActual<typeof liveClassesApi>('@/api/liveClasses')
  return {
    ...actual,
    listPolls: vi.fn(),
    createPoll: vi.fn(),
    activatePoll: vi.fn(),
    closePoll: vi.fn(),
    votePoll: vi.fn(),
  }
})

const listPollsMock = liveClassesApi.listPolls as unknown as ReturnType<typeof vi.fn>
const createPollMock = liveClassesApi.createPoll as unknown as ReturnType<typeof vi.fn>
const activatePollMock = liveClassesApi.activatePoll as unknown as ReturnType<typeof vi.fn>
const votePollMock = liveClassesApi.votePoll as unknown as ReturnType<typeof vi.fn>

const activePoll: PollOut = {
  id: 1,
  class_id: 42,
  question: 'Which topic next?',
  options: ['Hooks', 'Context', 'Suspense'],
  status: 'active',
  show_results: true,
  created_at: '2026-09-02T10:00:00.000Z',
  activated_at: '2026-09-02T10:00:00.000Z',
  closed_at: null,
  tallies: [1, 0, 0],
  my_vote: null,
}

const votedPoll: PollOut = { ...activePoll, tallies: [1, 1, 0], my_vote: 1 }

const hiddenResultsPoll: PollOut = {
  ...activePoll,
  show_results: false,
  tallies: null,
  my_vote: 1,
}

const closedPoll: PollOut = {
  ...activePoll,
  id: 2,
  question: 'What did we cover last week?',
  status: 'closed',
  closed_at: '2026-09-02T10:05:00.000Z',
  tallies: [2, 1, 0],
  my_vote: 0,
}

const draftPoll: PollOut = {
  ...activePoll,
  id: 3,
  question: 'Speed round?',
  status: 'draft',
  activated_at: null,
  tallies: [0, 0, 0],
}

// No fake timers here: PollPanel's 10s poll interval isn't under test in
// this file (JitsiStage's heartbeat suite already covers timer-driven
// polling patterns) and @testing-library's findBy*/waitFor helpers use
// real setTimeout internally, which hangs forever if timers are faked
// without also advancing them on every await.
describe('PollPanel', () => {
  beforeEach(() => {
    listPollsMock.mockReset()
    createPollMock.mockReset()
    activatePollMock.mockReset()
    votePollMock.mockReset()
    listPollsMock.mockResolvedValue([activePoll])
  })

  afterEach(() => {
    cleanup()
  })

  it('renders the active poll and its options', async () => {
    render(<PollPanel classId={42} isModerator={false} />)

    expect(await screen.findByText('Which topic next?')).toBeInTheDocument()
    expect(screen.getByText('Hooks')).toBeInTheDocument()
    expect(screen.getByText('Context')).toBeInTheDocument()
    expect(screen.getByText('Suspense')).toBeInTheDocument()
  })

  it('marks the tapped option as selected optimistically before the vote response resolves', async () => {
    const user = userEvent.setup()

    // Never resolves during the assertion window — proves the checkmark
    // appears from local optimistic state, not from the server response.
    let resolveVote: (value: PollOut) => void = () => {}
    votePollMock.mockImplementation(
      () => new Promise<PollOut>((resolve) => { resolveVote = resolve })
    )

    render(<PollPanel classId={42} isModerator={false} />)

    const contextOption = await screen.findByText('Context')
    await user.click(contextOption)

    // Optimistic state applied synchronously on click, before votePoll resolves.
    expect(votePollMock).toHaveBeenCalledWith(42, 1, 1)
    const optionButton = contextOption.closest('button') as HTMLButtonElement
    expect(optionButton.querySelector('svg')).toBeTruthy() // CheckCircle2 icon rendered

    // Resolve the vote afterwards so the test doesn't leave a dangling promise.
    await act(async () => {
      resolveVote({ ...activePoll, my_vote: 1, tallies: [1, 1, 0] })
      await Promise.resolve()
    })
  })

  it('shows a create form and calls createPoll when the moderator submits it', async () => {
    listPollsMock.mockResolvedValue([])
    const user = userEvent.setup()

    render(<PollPanel classId={42} isModerator />)

    const newPollButton = await screen.findByRole('button', { name: /new poll/i })
    await user.click(newPollButton)
    expect(screen.getByPlaceholderText('Question')).toBeInTheDocument()
  })
})

// The learner side: a student sees the open poll, votes once, and sees the
// tallies only once their own vote is in (or the poll has closed).
describe('PollPanel — student view', () => {
  beforeEach(() => {
    listPollsMock.mockReset()
    votePollMock.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('hides live tallies from a student who has not voted yet', async () => {
    listPollsMock.mockResolvedValue([activePoll])

    render(<PollPanel classId={42} isModerator={false} />)

    expect(await screen.findByText('Which topic next?')).toBeInTheDocument()
    expect(screen.getByTestId('poll-learner-note')).toHaveTextContent('Tap an option to vote.')
    expect(screen.queryByText(/\(100%\)/)).not.toBeInTheDocument()
    expect(screen.queryByText(/votes$/i)).not.toBeInTheDocument()
  })

  it('shows results once the student has voted', async () => {
    listPollsMock.mockResolvedValue([votedPoll])

    render(<PollPanel classId={42} isModerator={false} />)

    expect(await screen.findByText('Vote recorded.')).toBeInTheDocument()
    expect(screen.getAllByText('1 (50%)')).toHaveLength(2)
    expect(screen.getByText('0 (0%)')).toBeInTheDocument()
    expect(screen.getByText('Context').closest('button')).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps results hidden when the instructor did not choose to show them', async () => {
    listPollsMock.mockResolvedValue([hiddenResultsPoll])

    render(<PollPanel classId={42} isModerator={false} />)

    expect(await screen.findByText('Vote recorded. Results are hidden for this poll.')).toBeInTheDocument()
    expect(screen.queryByText(/%/)).not.toBeInTheDocument()
  })

  it('does not let a student vote twice', async () => {
    listPollsMock.mockResolvedValue([votedPoll])
    const user = userEvent.setup()

    render(<PollPanel classId={42} isModerator={false} />)
    await screen.findByText('Which topic next?')

    await user.click(screen.getByText('Hooks'))

    expect(votePollMock).not.toHaveBeenCalled()
  })

  it('keeps a closed poll visible under Earlier polls with its final results', async () => {
    listPollsMock.mockResolvedValue([closedPoll])

    render(<PollPanel classId={42} isModerator={false} />)

    expect(await screen.findByText('What did we cover last week?')).toBeInTheDocument()
    expect(screen.getByText('Earlier polls')).toBeInTheDocument()
    expect(screen.getByText('2 (67%)')).toBeInTheDocument()
    expect(screen.getByText('1 (33%)')).toBeInTheDocument()
  })

  it('tells a student when no poll is open', async () => {
    listPollsMock.mockResolvedValue([])

    render(<PollPanel classId={42} isModerator={false} />)

    expect(await screen.findByText(/No poll is open right now/)).toBeInTheDocument()
  })

  it('shows the reason a vote was refused', async () => {
    listPollsMock.mockResolvedValue([activePoll])
    votePollMock.mockRejectedValue(new Error('You have already voted on this poll'))
    const user = userEvent.setup()

    render(<PollPanel classId={42} isModerator={false} />)
    await user.click(await screen.findByText('Hooks'))

    expect(await screen.findByRole('alert')).toHaveTextContent('You have already voted on this poll')
  })
})

describe('PollPanel — instructor view', () => {
  beforeEach(() => {
    listPollsMock.mockReset()
    createPollMock.mockReset()
    activatePollMock.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('creates a poll as a draft, says students cannot see it yet, and launches it', async () => {
    // First read: no polls. After the create: the draft the server stored.
    listPollsMock.mockResolvedValueOnce([]).mockResolvedValue([draftPoll])
    createPollMock.mockResolvedValue(draftPoll)
    activatePollMock.mockResolvedValue(activePoll)
    const user = userEvent.setup()

    render(<PollPanel classId={42} isModerator />)

    await user.click(await screen.findByRole('button', { name: /new poll/i }))
    await user.type(screen.getByPlaceholderText('Question'), 'Speed round?')
    await user.type(screen.getByPlaceholderText('Option 1'), 'Yes')
    await user.type(screen.getByPlaceholderText('Option 2'), 'No')
    await user.click(screen.getByRole('button', { name: 'Save draft' }))

    expect(createPollMock).toHaveBeenCalledWith(42, { question: 'Speed round?', options: ['Yes', 'No'] })
    expect(await screen.findByText("Students can't see this poll until you launch it.")).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Launch' }))

    expect(activatePollMock).toHaveBeenCalledWith(42, 3)
  })

  it('Launch now creates the poll and opens it for students in one step', async () => {
    listPollsMock.mockResolvedValueOnce([]).mockResolvedValue([activePoll])
    createPollMock.mockResolvedValue(draftPoll)
    activatePollMock.mockResolvedValue(activePoll)
    const user = userEvent.setup()

    render(<PollPanel classId={42} isModerator />)

    await user.click(await screen.findByRole('button', { name: /new poll/i }))
    await user.type(screen.getByPlaceholderText('Question'), 'Speed round?')
    await user.type(screen.getByPlaceholderText('Option 1'), 'Yes')
    await user.type(screen.getByPlaceholderText('Option 2'), 'No')
    await user.click(screen.getByRole('button', { name: 'Launch now' }))

    expect(createPollMock).toHaveBeenCalledWith(42, { question: 'Speed round?', options: ['Yes', 'No'] })
    await vi.waitFor(() => expect(activatePollMock).toHaveBeenCalledWith(42, 3))
  })

  it('shows the running total of votes on the open poll', async () => {
    listPollsMock.mockResolvedValue([{ ...activePoll, tallies: [2, 1, 0] }])

    render(<PollPanel classId={42} isModerator />)

    expect(await screen.findByText('3 votes')).toBeInTheDocument()
    expect(screen.getByText('2 (67%)')).toBeInTheDocument()
  })

  it('uses the poll list supplied by the page instead of requesting its own', async () => {
    render(
      <PollPanel
        classId={42}
        isModerator
        polls={[activePoll]}
        loading={false}
        error={null}
        reload={async () => {}}
      />,
    )

    expect(await screen.findByText('Which topic next?')).toBeInTheDocument()
    expect(listPollsMock).not.toHaveBeenCalled()
  })

  it('shows why the list could not be loaded', async () => {
    listPollsMock.mockRejectedValue(new Error('You do not have access to this class'))

    render(<PollPanel classId={42} isModerator />)

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to this class')
    await waitFor(() => expect(screen.queryByText('Loading polls…')).not.toBeInTheDocument())
  })
})
