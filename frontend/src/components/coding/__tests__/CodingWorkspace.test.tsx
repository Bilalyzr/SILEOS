import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AxiosError, AxiosHeaders } from 'axios'
import userEvent from '@testing-library/user-event'
import { CodingWorkspace } from '../CodingWorkspace'
import * as coding from '@/api/coding'
import type { CodingCaseResult, CodingSubmission, LearnerChallenge } from '@/api/coding'

vi.mock('@/api/coding', async () => {
  const actual = await vi.importActual<typeof coding>('@/api/coding')
  return {
    ...actual,
    codingAPI: {
      ...actual.codingAPI,
      learnerChallenge: vi.fn(),
      run: vi.fn(),
      submit: vi.fn(),
      submission: vi.fn(),
    },
  }
})
vi.mock('@/components/coding/CodeEditor', () => ({
  default: ({ value, onChange }: { value: string; onChange: (next: string) => void }) => (
    <textarea aria-label="Source code" value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}))
vi.mock('@/components/coding/PairPanel', () => ({ PairPanel: () => null }))
vi.mock('@/components/coding/ReviewThread', () => ({ ReviewThread: () => null }))
vi.mock('@/components/coding/useCodingDraft', () => ({
  useCodingDraft: () => ({ status: 'idle', save: vi.fn(), restore: async () => null }),
}))

const api = coding.codingAPI as unknown as Record<string, ReturnType<typeof vi.fn>>

const challenge: LearnerChallenge = {
  id: 3,
  course_id: 5,
  tenant_id: null,
  slug: 'add-two-integers-abc',
  status: 'published',
  version: 1,
  published_at: '2026-12-01T10:00:00.000Z',
  title: 'Add two integers',
  problem_statement: 'Read two integers and print their sum.',
  input_format: 'Two integers.',
  output_format: 'One integer.',
  constraints_text: '',
  allowed_languages: ['python'],
  starter_code: { python: '# write here\n' },
  time_limit_ms: 1000,
  memory_limit_mb: 128,
  max_source_bytes: 65536,
  max_attempts: 3,
  sample_cases: [
    { id: 11, ordinal: 1, input_text: '2 3', expected_output: '5', comparison: 'trimmed' },
  ],
  attempts_used: 0,
}

const sampleResult: CodingCaseResult = {
  test_case_id: 11,
  visibility: 'sample',
  status: 'passed',
  actual_output: '5',
  stderr: '',
  execution_ms: 12,
  memory_kb: 9000,
  score_awarded: 1,
}

const hiddenResult: CodingCaseResult = {
  test_case_id: null,
  visibility: 'hidden',
  status: 'passed',
  actual_output: '',
  stderr: '',
  execution_ms: 10,
  memory_kb: 8000,
  score_awarded: 1,
}

function result(overrides: Partial<CodingCaseResult>): CodingCaseResult {
  return { ...sampleResult, ...overrides }
}

function submission(overrides: Partial<CodingSubmission> = {}): CodingSubmission {
  return {
    id: 101,
    challenge_id: 3,
    challenge_slug: 'add-two-integers-abc',
    language: 'python',
    source_code: 'print(5)',
    source_sha256: 'abc',
    status: 'passed',
    score: 100,
    passed_cases: 1,
    total_cases: 1,
    error_code: '',
    attempt_number: 1,
    judge_version: 'runner-1.0',
    submitted_at: '2026-12-01T10:00:00.000Z',
    started_at: null,
    completed_at: null,
    results: [sampleResult],
    ...overrides,
  }
}

const practice = (overrides: Partial<CodingSubmission> = {}) =>
  submission({ is_practice: true, attempt_number: 1, ...overrides })

function renderWorkspace(props: Partial<Parameters<typeof CodingWorkspace>[0]> = {}) {
  return render(
    <MemoryRouter>
      <CodingWorkspace slug="add-two-integers-abc" {...props} />
    </MemoryRouter>,
  )
}

/** Wait for the challenge, then type code into the editor. */
async function typeCode(code: string) {
  await screen.findByText('Read two integers and print their sum.')
  fireEvent.change(screen.getByLabelText('Source code'), { target: { value: code } })
}

describe('CodingWorkspace — Run before Submit', () => {
  beforeEach(() => {
    api.learnerChallenge.mockReset().mockResolvedValue(challenge)
    api.run.mockReset()
    api.submit.mockReset()
    api.submission.mockReset()
  })
  afterEach(() => cleanup())

  it('offers Run and Submit attempt as two separate actions', async () => {
    renderWorkspace()

    await screen.findByText('Read two integers and print their sum.')

    expect(screen.getByRole('button', { name: 'Run' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit attempt' })).toBeInTheDocument()
  })

  it('Run sends the code to the run endpoint only, and shows the output', async () => {
    api.run.mockResolvedValue(practice())
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode('print(2 + 3)\n')

    await user.click(screen.getByRole('button', { name: 'Run' }))

    expect(api.run).toHaveBeenCalledTimes(1)
    expect(api.run.mock.calls[0].slice(0, 3)).toEqual(['add-two-integers-abc', 'python', 'print(2 + 3)\n'])
    expect(api.submit).not.toHaveBeenCalled()
    const panel = await screen.findByTestId('run-panel')
    expect(panel).toHaveTextContent('Sample cases passed')
    expect(panel).toHaveTextContent('Input2 3')
    expect(panel).toHaveTextContent('Your output5')
    expect(panel).toHaveTextContent('Run · not an attempt')
  })

  it('shows the expected output next to the learner\'s output when a sample case fails', async () => {
    api.run.mockResolvedValue(
      practice({ status: 'failed', score: 0, passed_cases: 0, results: [result({ status: 'wrong_answer', actual_output: '6', score_awarded: 0 })] }),
    )
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode('print(2 * 3)\n')

    await user.click(screen.getByRole('button', { name: 'Run' }))

    const panel = await screen.findByTestId('run-panel')
    expect(panel).toHaveTextContent('Output does not match the sample cases')
    expect(panel).toHaveTextContent('Wrong answer')
    expect(panel).toHaveTextContent('Expected5')
    expect(panel).toHaveTextContent('Your output6')
  })

  it('a task with no expected output says the code ran instead of reporting a wrong answer', async () => {
    api.learnerChallenge.mockResolvedValue({
      ...challenge,
      sample_cases: [{ id: 11, ordinal: 1, input_text: '', expected_output: '', comparison: 'trimmed' }],
    })
    api.run.mockResolvedValue(
      practice({ status: 'failed', score: 0, passed_cases: 0, results: [result({ status: 'wrong_answer', actual_output: 'hello', score_awarded: 0 })] }),
    )
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode("print('hello')\n")

    await user.click(screen.getByRole('button', { name: 'Run' }))

    const panel = await screen.findByTestId('run-panel')
    expect(panel).toHaveTextContent('Your code ran')
    expect(panel).toHaveTextContent('Your outputhello')
    expect(panel).not.toHaveTextContent('Wrong answer')
    expect(panel).not.toHaveTextContent('does not match')
    expect(panel).not.toHaveTextContent('Expected')
  })

  it('shows the error text when the code crashes', async () => {
    const stderr = "TypeError: unsupported operand type(s) for +: 'str' and 'int'"
    api.run.mockResolvedValue(
      practice({ status: 'failed', score: 0, passed_cases: 0, results: [result({ status: 'runtime_error', actual_output: '', stderr, score_awarded: 0 })] }),
    )
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode('print("a" + 1)\n')

    await user.click(screen.getByRole('button', { name: 'Run' }))

    const panel = await screen.findByTestId('run-panel')
    expect(panel).toHaveTextContent('Runtime error')
    expect(panel).toHaveTextContent('TypeError: unsupported operand type(s)')
  })

  it('keeps polling until the run has finished', async () => {
    api.run.mockResolvedValue(practice({ status: 'queued', results: [] }))
    api.submission.mockResolvedValue(practice())
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode('print(5)\n')

    await user.click(screen.getByRole('button', { name: 'Run' }))

    expect(await screen.findByTestId('run-panel')).toHaveTextContent('Running your code…')
    expect(await screen.findByText('Sample cases passed', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(api.submission).toHaveBeenCalledWith(101)
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled()
  })

  it('a run is not an attempt: attempts left do not change and no review is offered', async () => {
    api.run.mockResolvedValue(practice())
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode('print(5)\n')
    expect(screen.getByText('3 attempts left')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Run' }))
    await screen.findByTestId('run-panel')

    expect(screen.getByText('3 attempts left')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ask for a review/i })).not.toBeInTheDocument()
  })

  it('Submit attempt is the graded run: it uses an attempt and offers review', async () => {
    api.submit.mockResolvedValue(submission({ results: [sampleResult, hiddenResult], passed_cases: 2, total_cases: 2 }))
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode('print(5)\n')

    await user.click(screen.getByRole('button', { name: 'Submit attempt' }))

    expect(api.submit).toHaveBeenCalledTimes(1)
    expect(api.run).not.toHaveBeenCalled()
    await screen.findByRole('button', { name: /ask for a review/i })
    expect(screen.getByText('2 attempts left')).toBeInTheDocument()
    // The learner's own output for a sample case is shown for graded attempts too.
    expect(screen.getByTestId('case-1')).toHaveTextContent('Your output5')
  })

  it('never shows output for a hidden case', async () => {
    api.submit.mockResolvedValue(
      submission({
        status: 'failed',
        score: 50,
        passed_cases: 1,
        total_cases: 2,
        results: [sampleResult, result({ ...hiddenResult, status: 'wrong_answer' })],
      }),
    )
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode('print(5)\n')

    await user.click(screen.getByRole('button', { name: 'Submit attempt' }))

    expect(await screen.findByText('Hidden 1: Wrong answer')).toBeInTheDocument()
    expect(screen.queryByTestId('case-2')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('case-details')).toHaveLength(1)
  })

  it('routes Run and Submit through the live-class overrides when provided', async () => {
    const submitOverride = vi.fn().mockResolvedValue(submission())
    const runOverride = vi.fn().mockResolvedValue(practice())
    const user = userEvent.setup()
    renderWorkspace({ embedded: true, submitOverride, runOverride })
    await typeCode('print(5)\n')

    await user.click(screen.getByRole('button', { name: 'Run' }))
    await screen.findByTestId('run-panel')
    await user.click(screen.getByRole('button', { name: 'Submit attempt' }))
    await screen.findByRole('button', { name: /ask for a review/i })

    expect(runOverride).toHaveBeenCalledTimes(1)
    expect(runOverride.mock.calls[0].slice(0, 2)).toEqual(['python', 'print(5)\n'])
    expect(submitOverride).toHaveBeenCalledTimes(1)
    expect(api.run).not.toHaveBeenCalled()
    expect(api.submit).not.toHaveBeenCalled()
    // Live copy: a submission goes to the instructor.
    expect(screen.getByText(/Submit attempt sends your code to your instructor/)).toBeInTheDocument()
  })

  it('tells the learner when the code has changed since the run', async () => {
    api.run.mockResolvedValue(practice())
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode('print(5)\n')

    await user.click(screen.getByRole('button', { name: 'Run' }))
    await screen.findByTestId('run-panel')
    expect(screen.getByTestId('run-note')).toHaveTextContent('Sample cases only. Hidden cases run when you Submit attempt.')

    fireEvent.change(screen.getByLabelText('Source code'), { target: { value: 'print(6)\n' } })

    expect(screen.getByTestId('run-note')).toHaveTextContent('Your code has changed since this run.')
  })

  it('shows why a run was refused', async () => {
    // The server refuses with 422/429 and puts the reason in `detail`.
    api.run.mockRejectedValue(
      new AxiosError('Too Many Requests', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 429,
        statusText: 'Too Many Requests',
        data: { detail: 'You are running code too quickly. Wait a minute, then try again.' },
        headers: {},
        config: { headers: new AxiosHeaders() },
      }),
    )
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode('print(5)\n')

    await user.click(screen.getByRole('button', { name: 'Run' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('You are running code too quickly.')
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled()
  })

  it('clears the previous result when the challenge changes', async () => {
    api.run.mockResolvedValue(practice())
    const user = userEvent.setup()
    const view = renderWorkspace()
    await typeCode('print(5)\n')
    await user.click(screen.getByRole('button', { name: 'Run' }))
    await screen.findByTestId('run-panel')

    // The instructor pushes the next challenge in the live class.
    api.learnerChallenge.mockResolvedValue({ ...challenge, slug: 'next-task-def', title: 'Next task' })
    view.rerender(
      <MemoryRouter>
        <CodingWorkspace slug="next-task-def" />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Next task')).toBeInTheDocument()
    expect(screen.queryByTestId('run-panel')).not.toBeInTheDocument()
  })

  it('disables both actions while the judge is busy', async () => {
    let finishRun: (value: CodingSubmission) => void = () => {}
    api.run.mockImplementation(() => new Promise<CodingSubmission>((resolve) => { finishRun = resolve }))
    const user = userEvent.setup()
    renderWorkspace()
    await typeCode('print(5)\n')

    await user.click(screen.getByRole('button', { name: 'Run' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Running…' })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Submit attempt' })).toBeDisabled()
    finishRun(practice())
    await screen.findByTestId('run-panel')
    expect(screen.getByRole('button', { name: 'Submit attempt' })).toBeEnabled()
  })
})
