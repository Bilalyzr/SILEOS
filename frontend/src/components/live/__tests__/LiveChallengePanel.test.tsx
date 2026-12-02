import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { LiveChallengePanel } from '../LiveChallengePanel'
import * as liveCoding from '@/api/liveCoding'
import type { LiveCodingChallenge } from '@/api/liveCoding'

vi.mock('@/api/liveCoding', async () => {
  const actual = await vi.importActual<typeof liveCoding>('@/api/liveCoding')
  return {
    ...actual,
    liveCodingAPI: {
      ...actual.liveCodingAPI,
      list: vi.fn(),
      push: vi.fn(),
      pushQuick: vi.fn(),
      close: vi.fn(),
      reveal: vi.fn(),
      board: vi.fn(),
      submit: vi.fn(),
      run: vi.fn(),
    },
  }
})

vi.mock('@/api/coding', async () => {
  const actual = await vi.importActual<typeof import('@/api/coding')>('@/api/coding')
  return { ...actual, codingAPI: { ...actual.codingAPI, editorChallenges: vi.fn().mockResolvedValue([]) } }
})

// The real workspace has its own suite; here it only needs to show how the
// live panel wires it up and to let a test fire its Run / Submit actions.
vi.mock('@/components/coding/CodingWorkspace', () => ({
  CodingWorkspace: ({ slug, submitOverride, runOverride }: {
    slug: string
    submitOverride?: (...args: unknown[]) => Promise<unknown>
    runOverride?: (...args: unknown[]) => Promise<unknown>
  }) => (
    <div data-testid="workspace">
      {slug}
      <button onClick={() => void runOverride?.('python', 'print(5)\n', 'live-run-0001')}>fire run</button>
      <button onClick={() => void submitOverride?.('python', 'print(5)\n', 'live-submit-0001')}>fire submit</button>
    </div>
  ),
}))

const api = liveCoding.liveCodingAPI as unknown as Record<string, ReturnType<typeof vi.fn>>

const openChallenge: LiveCodingChallenge = {
  id: 7,
  class_id: 42,
  challenge_id: 3,
  challenge_slug: 'add-two-integers-abc',
  challenge_title: 'Add two integers',
  status: 'open',
  graded: false,
  instructions: 'Read two numbers.',
  pushed_at: '2026-11-27T10:00:00.000Z',
  closed_at: null,
  solution_revealed: false,
  model_solution: null,
}

const emptyBoard = {
  live_id: 7,
  status: 'open' as const,
  graded: false,
  pending_submissions: 0,
  summary: { learners_submitted: 0, learners_passed: 0 },
  rows: [],
  my_row: null,
}

describe('LiveChallengePanel', () => {
  beforeEach(() => {
    api.list.mockReset()
    api.board.mockReset()
    api.board.mockResolvedValue(emptyBoard)
  })

  afterEach(() => {
    cleanup()
  })

  it('shows learners the open challenge and their own result', async () => {
    api.list.mockResolvedValue([openChallenge])
    render(<LiveChallengePanel classId={42} />)
    await waitFor(() => expect(screen.getByTestId('workspace')).toHaveTextContent('add-two-integers-abc'))
    expect(screen.getByText('Add two integers')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('live-my-result')).toHaveTextContent('No submission yet.'))
  })

  it('renders nothing for learners when no challenge is open or revealed', async () => {
    api.list.mockResolvedValue([])
    const { container } = render(<LiveChallengePanel classId={42} />)
    await waitFor(() => expect(api.list).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the model solution to learners only after reveal', async () => {
    api.list.mockResolvedValue([
      {
        ...openChallenge,
        status: 'closed',
        solution_revealed: true,
        model_solution: 'print(2 + 3)',
      },
    ])
    render(<LiveChallengePanel classId={42} />)
    await waitFor(() => expect(screen.getByText('print(2 + 3)')).toBeInTheDocument())
  })

  it('gives instructors the push form and the live results board', async () => {
    api.list.mockResolvedValue([openChallenge])
    render(<LiveChallengePanel classId={42} isStaff courseId={5} />)
    await waitFor(() => expect(screen.getByTestId('live-board')).toBeInTheDocument())
    expect(screen.getByText(/is open\. Close it before sending another/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
  })

  it('lets instructors type a task during class, with no published challenge needed', async () => {
    api.list.mockResolvedValue([])
    api.pushQuick.mockResolvedValue({ ...openChallenge, quick: true })
    render(<LiveChallengePanel classId={42} isStaff courseId={5} />)
    const send = await screen.findByRole('button', { name: 'Send to learners' })
    expect(send).toBeDisabled()
    expect(screen.queryByText(/No published challenges/)).toBeNull()
    fireEvent.change(screen.getByLabelText(/Task title/), { target: { value: 'Sum' } })
    fireEvent.change(screen.getByLabelText(/What should learners do/), { target: { value: 'Print a+b' } })
    expect(send).toBeEnabled()
    fireEvent.click(send)
    await waitFor(() => expect(api.pushQuick).toHaveBeenCalledWith(42, expect.objectContaining({ title: 'Sum', problem: 'Print a+b', language: 'python' })))
  })

  it('shows the instructor each learner\'s output and code', async () => {
    api.list.mockResolvedValue([{ ...openChallenge, quick: true }])
    api.board.mockResolvedValue({
      ...emptyBoard,
      expects_output: false,
      summary: { learners_submitted: 1, learners_passed: 0 },
      rows: [{
        user_id: 9, learner_name: 'Asha', best_score: 0, passed: false, attempts: 2, total_ms: 10, peak_memory_kb: 1, rank: 1,
        latest_outcome: 'ran', latest_output: '5\n', latest_error: '', latest_language: 'python', latest_code: 'print(2+3)',
      }],
    })
    render(<LiveChallengePanel classId={42} isStaff courseId={5} />)
    await waitFor(() => expect(screen.getByTestId('live-learner-output')).toHaveTextContent('5'))
    expect(screen.getByText('print(2+3)')).toBeInTheDocument()
    expect(screen.getByTestId('live-board-row')).toHaveTextContent('Asha')
    expect(screen.getByTestId('live-board-row')).toHaveTextContent('ran')
    expect(screen.getByTestId('live-board')).toHaveTextContent('1 ran code')
  })

  // Learners used to have no way to run their code before it went to the
  // instructor's board: the live panel only wired up a submit action.
  describe('run before submit', () => {
    const submission = { id: 101, status: 'queued', is_practice: false }

    beforeEach(() => {
      api.run.mockReset()
      api.submit.mockReset()
    })

    it("sends a learner's Run to the live run endpoint, not to submissions", async () => {
      api.list.mockResolvedValue([openChallenge])
      api.run.mockResolvedValue({ live_id: 7, counts_for_grade: false, submission: { ...submission, is_practice: true } })
      render(<LiveChallengePanel classId={42} />)

      fireEvent.click(await screen.findByRole('button', { name: 'fire run' }))

      await waitFor(() => expect(api.run).toHaveBeenCalledWith(7, 'python', 'print(5)\n', 'live-run-0001'))
      expect(api.submit).not.toHaveBeenCalled()
      // A run is not a submission, so nothing is reported as one.
      expect(screen.queryByText(/Last submission:/)).not.toBeInTheDocument()
    })

    it("sends a learner's Submit attempt to the live submissions endpoint", async () => {
      api.list.mockResolvedValue([openChallenge])
      api.submit.mockResolvedValue({ live_id: 7, counts_for_grade: false, submission })
      render(<LiveChallengePanel classId={42} />)

      fireEvent.click(await screen.findByRole('button', { name: 'fire submit' }))

      await waitFor(() => expect(api.submit).toHaveBeenCalledWith(7, 'python', 'print(5)\n', 'live-submit-0001'))
      expect(api.run).not.toHaveBeenCalled()
      expect(screen.getByText(/Last submission: queued/)).toBeInTheDocument()
    })

    it('tells learners of an output-only task to check their output with Run before sending it', async () => {
      api.list.mockResolvedValue([{ ...openChallenge, quick: true, expects_output: false }])
      render(<LiveChallengePanel classId={42} />)

      const note = await screen.findByTestId('live-output-only-note')
      expect(note).toHaveTextContent('use Run to check your output first')
      expect(note).toHaveTextContent('Your instructor sees what you send with Submit attempt')
    })

    it('tells a learner when Run is unavailable because the challenge has no sample case', async () => {
      api.list.mockResolvedValue([{ ...openChallenge, runnable: false }])
      render(<LiveChallengePanel classId={42} />)

      expect(await screen.findByTestId('live-not-runnable-note')).toHaveTextContent('Run is not available')
    })

    it('shows no run warning for a challenge that has a sample case', async () => {
      api.list.mockResolvedValue([{ ...openChallenge, runnable: true }])
      render(<LiveChallengePanel classId={42} />)

      await screen.findByTestId('workspace')
      expect(screen.queryByTestId('live-not-runnable-note')).toBeNull()
    })
  })
})
