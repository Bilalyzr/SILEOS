import * as React from 'react'
import { codingAPI, type CodingLanguage, type CodingSubmission, type EditorChallenge } from '@/api/coding'
import { plannerError } from '@/api/planner'
import { liveCodingAPI, type LiveBoard, type LiveCodingChallenge, type LiveQuickPush } from '@/api/liveCoding'
import { CodingWorkspace } from '@/components/coding/CodingWorkspace'

const BOARD_POLL_MS = 5_000

export interface LiveChallengePanelProps {
  classId: number
  /** Instructor console: push, close, reveal and watch the board. */
  isStaff?: boolean
  /** Required for staff, to list the course's published challenges. */
  courseId?: number
  className?: string
}

/**
 * Live coding exercises for a class session.
 * Staff type a task on the spot (or reuse a published challenge), watch every
 * learner's output on the results board and reveal the model solution after
 * closing. Learners work on the open challenge inside
 * the live view; their submissions go through the live endpoint.
 */
export const LiveChallengePanel: React.FC<LiveChallengePanelProps> = ({ classId, isStaff = false, courseId, className = '' }) => {
  const [items, setItems] = React.useState<LiveCodingChallenge[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')
  const [message, setMessage] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const load = React.useCallback(async () => {
    try {
      setItems(await liveCodingAPI.list(classId))
      setError('')
    } catch (reason) {
      setError(plannerError(reason))
    } finally {
      setLoading(false)
    }
  }, [classId])

  React.useEffect(() => {
    void load()
    const id = window.setInterval(() => void load(), BOARD_POLL_MS)
    return () => window.clearInterval(id)
  }, [load])

  const open = items.find((item) => item.status === 'open') || null
  // Learners see nothing in the live view until there is something to work on.
  const hasLearnerContent = Boolean(open) || items.some((item) => item.solution_revealed && item.model_solution)
  if (!isStaff && (loading || !hasLearnerContent)) return null

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
      setMessage(success)
      await load()
      return true
    } catch (reason) {
      setError(plannerError(reason))
      return false
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`space-y-4 ${className}`} aria-label="Live coding challenges">
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {message && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{message}</div>}

      {isStaff ? (
        <StaffView
          items={items}
          open={open}
          loading={loading}
          busy={busy}
          courseId={courseId}
          onPush={(body) => run(() => liveCodingAPI.push(classId, body), 'Challenge pushed to learners.')}
          onPushQuick={(body) => run(() => liveCodingAPI.pushQuick(classId, body), 'Task sent to learners.')}
          onClose={(item) => run(() => liveCodingAPI.close(item.id), 'Challenge closed. Learners can no longer submit.')}
          onReveal={(item) => run(() => liveCodingAPI.reveal(item.id), 'Model solution revealed to learners.')}
        />
      ) : (
        <LearnerView items={items} open={open} loading={loading} />
      )}
    </section>
  )
}

function StaffView({
  items, open, loading, busy, courseId, onPush, onPushQuick, onClose, onReveal,
}: {
  items: LiveCodingChallenge[]
  open: LiveCodingChallenge | null
  loading: boolean
  busy: boolean
  courseId?: number
  onPush: (body: { challenge_id: number; graded: boolean; instructions: string; model_solution: string }) => Promise<boolean>
  onPushQuick: (body: LiveQuickPush) => Promise<boolean>
  onClose: (item: LiveCodingChallenge) => Promise<boolean>
  onReveal: (item: LiveCodingChallenge) => Promise<boolean>
}) {
  const [published, setPublished] = React.useState<EditorChallenge[]>([])
  const [challengeId, setChallengeId] = React.useState(0)
  const [graded, setGraded] = React.useState(false)
  const [instructions, setInstructions] = React.useState('')
  const [solution, setSolution] = React.useState('')
  const [quick, setQuick] = React.useState<LiveQuickPush>({
    title: '', problem: '', language: 'python', starter_code: '', sample_input: '', expected_output: '', graded: false, model_solution: '',
  })
  const setField = <K extends keyof LiveQuickPush>(key: K, value: LiveQuickPush[K]) => setQuick((current) => ({ ...current, [key]: value }))
  const sendQuick = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!quick.title.trim() || !quick.problem.trim()) return
    const ok = await onPushQuick(quick)
    if (ok) setQuick((current) => ({ ...current, title: '', problem: '', starter_code: '', sample_input: '', expected_output: '', model_solution: '' }))
  }

  React.useEffect(() => {
    if (!courseId) return
    codingAPI.editorChallenges(courseId)
      .then((rows) => setPublished(rows.filter((row) => row.status === 'published')))
      .catch(() => setPublished([]))
  }, [courseId])

  const push = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!challengeId) return
    const ok = await onPush({ challenge_id: challengeId, graded, instructions, model_solution: solution })
    if (ok) { setInstructions(''); setSolution('') }
  }

  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="font-semibold text-slate-900">Give learners a coding task</h3>
        {open ? (
          <>
            <p className="mt-2 text-sm text-slate-600">“{open.challenge_title}” is open. Close it before sending another.</p>
            {open.runnable === false && (
              <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800" data-testid="live-not-runnable-warning">
                Learners cannot use Run on this challenge because it has no sample case. They can only Submit. Add a sample case in Coding Studio, or send a typed task instead.
              </p>
            )}
          </>
        ) : (
          <>
            <form onSubmit={(event) => void sendQuick(event)} className="mt-3 space-y-3" aria-label="Type a coding task">
              <p className="text-xs text-slate-500">Type the task now. Learners write and run code during the class, and you see each learner&apos;s code and output below.</p>
              <label className="block text-sm font-medium text-slate-800">Task title
                <input value={quick.title} maxLength={200} onChange={(event) => setField('title', event.target.value)} placeholder="e.g. Sum of two numbers" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="block text-sm font-medium text-slate-800">What should learners do?
                <textarea rows={3} maxLength={4000} value={quick.problem} onChange={(event) => setField('problem', event.target.value)} placeholder="Read two numbers and print their sum." className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="block text-sm font-medium text-slate-800">Language
                <select value={quick.language} onChange={(event) => setField('language', event.target.value as LiveQuickPush['language'])} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
                  <option value="python">Python</option>
                  <option value="javascript">JavaScript</option>
                  <option value="typescript">TypeScript</option>
                  <option value="java">Java</option>
                  <option value="cpp">C++</option>
                  <option value="c">C</option>
                </select>
              </label>
              <details className="rounded-lg border border-slate-200 p-3">
                <summary className="cursor-pointer text-sm font-medium text-slate-800">Optional: starter code, test input, expected output</summary>
                <div className="mt-3 space-y-3">
                  <label className="block text-sm font-medium text-slate-800">Starter code
                    <textarea rows={3} spellCheck={false} maxLength={20000} value={quick.starter_code} onChange={(event) => setField('starter_code', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs" />
                  </label>
                  <label className="block text-sm font-medium text-slate-800">Input given to every run
                    <textarea rows={2} spellCheck={false} maxLength={5000} value={quick.sample_input} onChange={(event) => setField('sample_input', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs" />
                  </label>
                  <label className="block text-sm font-medium text-slate-800">Expected output
                    <textarea rows={2} spellCheck={false} maxLength={5000} value={quick.expected_output} onChange={(event) => setField('expected_output', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs" />
                    <span className="mt-1 block text-xs font-normal text-slate-500">Leave empty to simply see what each learner&apos;s program prints. Fill it in to mark runs passed or failed.</span>
                  </label>
                  <label className="block text-sm font-medium text-slate-800">Model solution (revealed after you close)
                    <textarea rows={3} maxLength={65536} spellCheck={false} value={quick.model_solution} onChange={(event) => setField('model_solution', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs" />
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={quick.graded} onChange={(event) => setField('graded', event.target.checked)} />
                    Graded session (practice otherwise)
                  </label>
                </div>
              </details>
              <button type="submit" disabled={busy || !quick.title.trim() || !quick.problem.trim()} className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Send to learners</button>
            </form>
            {published.length > 0 && (
              <details className="mt-3 rounded-lg border border-slate-200 p-3">
                <summary className="cursor-pointer text-sm font-medium text-slate-800">Or use a challenge you already published</summary>
                <form onSubmit={(event) => void push(event)} className="mt-3 space-y-3">
                  <label className="block text-sm font-medium text-slate-800">Challenge
                    <select value={challengeId} onChange={(event) => setChallengeId(Number(event.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
                      <option value={0}>Choose a published challenge</option>
                      {published.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}
                    </select>
                  </label>
                  <label className="block text-sm font-medium text-slate-800">Instructions for learners
                    <textarea rows={2} maxLength={2000} value={instructions} onChange={(event) => setInstructions(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                  </label>
                  <label className="block text-sm font-medium text-slate-800">Model solution (revealed after you close)
                    <textarea rows={3} maxLength={65536} spellCheck={false} value={solution} onChange={(event) => setSolution(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs" />
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={graded} onChange={(event) => setGraded(event.target.checked)} />
                    Graded session (practice otherwise)
                  </label>
                  <button type="submit" disabled={busy || !challengeId} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Push to learners</button>
                </form>
              </details>
            )}
          </>
        )}
      </div>

      {open && <Board liveId={open.id} />}

      <div className="space-y-2">
        <h3 className="font-semibold text-slate-900">This session</h3>
        {loading && <p className="text-sm text-slate-500">Loading…</p>}
        {!loading && items.length === 0 && <p className="text-sm text-slate-500">Nothing pushed yet.</p>}
        {items.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
            <div>
              <span className="font-medium text-slate-900">{item.challenge_title}</span>
              <span className="ml-2 text-xs text-slate-500">{item.status === 'open' ? 'Open' : 'Closed'} · {item.graded ? 'Graded' : 'Practice'}</span>
            </div>
            <div className="flex gap-2">
              {item.status === 'open' && <button type="button" disabled={busy} onClick={() => void onClose(item)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium">Close</button>}
              {item.status === 'closed' && !item.solution_revealed && item.model_solution && <button type="button" disabled={busy} onClick={() => void onReveal(item)} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">Reveal solution</button>}
              {item.solution_revealed && <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700">Solution shared</span>}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

function LearnerView({ items, open, loading }: { items: LiveCodingChallenge[]; open: LiveCodingChallenge | null; loading: boolean }) {
  const [submitted, setSubmitted] = React.useState<CodingSubmission | null>(null)
  const revealed = items.filter((item) => item.solution_revealed && item.model_solution)

  const submit = React.useCallback(
    async (language: CodingLanguage, source: string, key: string) => {
      if (!open) throw new Error('This challenge is no longer open.')
      const result = await liveCodingAPI.submit(open.id, language, source, key)
      setSubmitted(result.submission)
      return result.submission
    },
    [open],
  )

  // "Run" before submitting: judged on the sample case only and, unlike a
  // submission, never shown on the instructor's results board.
  const run = React.useCallback(
    async (language: CodingLanguage, source: string, key: string) => {
      if (!open) throw new Error('This challenge is no longer open.')
      const result = await liveCodingAPI.run(open.id, language, source, key)
      return result.submission
    },
    [open],
  )

  if (loading) return null
  if (!open && revealed.length === 0) return null

  return (
    <>
      {open ? (
        <div className="space-y-3 rounded-2xl border border-violet-200 bg-white p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-600">Live challenge · {open.graded ? 'Graded' : 'Practice'}</p>
            <h3 className="font-semibold text-slate-900">{open.challenge_title}</h3>
            {open.instructions && <p className="mt-1 text-sm text-slate-600">{open.instructions}</p>}
          </div>
          {open.expects_output === false && (
            <p className="rounded-lg bg-violet-50 p-2 text-xs text-violet-800" data-testid="live-output-only-note">This task has no pass or fail. Your instructor sees what you send with Submit attempt, so use Run to check your output first.</p>
          )}
          {open.runnable === false && (
            <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800" data-testid="live-not-runnable-note">Run is not available for this challenge because it has no sample case. Submit attempt sends your code to your instructor.</p>
          )}
          <CodingWorkspace slug={open.challenge_slug} embedded submitOverride={submit} runOverride={run} />
          {submitted && <p className="text-xs text-slate-500">Last submission: {submitted.status.replace(/_/g, ' ')}</p>}
          <Board liveId={open.id} learner />
        </div>
      ) : null}

      {revealed.map((item) => (
        <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="font-semibold text-slate-900">Model solution · {item.challenge_title}</h3>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-100">{item.model_solution}</pre>
        </div>
      ))}
    </>
  )
}

function Board({ liveId, learner = false }: { liveId: number; learner?: boolean }) {
  const [board, setBoard] = React.useState<LiveBoard | null>(null)

  React.useEffect(() => {
    let active = true
    const fetchBoard = () => liveCodingAPI.board(liveId).then((data) => active && setBoard(data)).catch(() => undefined)
    void fetchBoard()
    const id = window.setInterval(() => void fetchBoard(), BOARD_POLL_MS)
    return () => { active = false; window.clearInterval(id) }
  }, [liveId])

  if (!board) return null

  if (learner) {
    const mine = board.my_row
    return (
      <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700" data-testid="live-my-result">
        {mine
          ? (board.expects_output === false
            ? <>Your last run was sent to your instructor · {mine.attempts} attempt{mine.attempts === 1 ? '' : 's'}</>
            : <>Your best: <strong>{mine.best_score}</strong> pts · {mine.passed ? 'passed' : 'not passed yet'} · {mine.attempts} attempt{mine.attempts === 1 ? '' : 's'}</>)
          : 'No submission yet.'}
        <span className="ml-2 text-xs text-slate-500">{board.expects_output === false ? `${board.summary.learners_submitted} learner${board.summary.learners_submitted === 1 ? '' : 's'} ran code` : `${board.summary.learners_passed} of ${board.summary.learners_submitted} learners have passed`}</span>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4" data-testid="live-board">
      <div className="flex items-center justify-between text-sm">
        <h3 className="font-semibold text-slate-900">Results board</h3>
        <span className="text-slate-500">{board.expects_output === false ? `${board.summary.learners_submitted} ran code` : `${board.summary.learners_passed} passed`} · {board.summary.learners_submitted} submitted{board.pending_submissions ? ` · ${board.pending_submissions} running` : ''}</span>
      </div>
      {(board.rows || []).length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No finished submissions yet.</p>
      ) : (
        <ol className="mt-3 divide-y divide-slate-100 text-sm">
          {(board.rows || []).map((row) => {
            const outcome = row.latest_outcome
            const label = outcome === 'ran' ? 'ran' : outcome === 'error' ? 'error' : row.passed ? 'passed' : 'not passed'
            return (
              <li key={row.user_id} className="py-2" data-testid="live-board-row">
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">{row.rank}. {row.learner_name || `Learner ${row.user_id}`}</span>
                    <span className="text-slate-600">{label} · {row.attempts} attempt{row.attempts === 1 ? '' : 's'}{board.expects_output === false ? '' : ` · ${row.best_score} pts`}</span>
                  </summary>
                  <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Output of their latest run</p>
                    <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-slate-950 p-2 text-xs text-slate-100" data-testid="live-learner-output">{row.latest_output || '(no output)'}</pre>
                    {row.latest_error ? <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded bg-red-950 p-2 text-xs text-red-100">{row.latest_error}</pre> : null}
                    {row.latest_code ? (
                      <>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Their code ({row.latest_language})</p>
                        <pre className="max-h-48 overflow-auto rounded bg-white p-2 text-xs text-slate-800 ring-1 ring-slate-200">{row.latest_code}</pre>
                      </>
                    ) : null}
                  </div>
                </details>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

export default LiveChallengePanel
