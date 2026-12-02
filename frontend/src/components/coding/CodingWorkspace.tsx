import { Component, Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Clock3, Cpu, Loader2, Play, Send, ShieldCheck, XCircle } from 'lucide-react'
import { codingAPI, type CodingLanguage, type CodingSubmission, type LearnerChallenge } from '@/api/coding'
import { codingReviewAPI } from '@/api/codingReview'
import { plannerError } from '@/api/planner'
import { ReviewThread } from './ReviewThread'
import { PairPanel } from './PairPanel'
import { buildPreviewDocument, decodeCheck, describeCheck, isWebChallenge, isWebLanguage } from './webChecks'
import { codingEditorMode } from './editorConfig'
import { errorLocations, type ErrorLocation } from './errorLocations'
import { useCodingDraft, type DraftStatus } from './useCodingDraft'

// Monaco is large, so it loads only when a workspace opens. If it fails to load,
// the boundary below falls back to the plain textarea.
const CodeEditor = lazy(() => import('./CodeEditor'))

const terminal = new Set(['passed', 'failed', 'error', 'cancelled'])
const languageLabels: Record<CodingLanguage, string> = {
  python: 'Python', javascript: 'JavaScript', typescript: 'TypeScript', java: 'Java', cpp: 'C++', c: 'C', html: 'HTML', css: 'CSS',
}

const draftLabels: Record<DraftStatus, string> = {
  idle: '',
  saving: 'Saving draft…',
  saved: 'Draft saved to your account',
  'device-only': 'Draft kept on this device only (offline)',
}

interface CodingWorkspaceProps {
  slug: string
  /** Inside a lesson: no page header, single column, shorter editor. */
  embedded?: boolean
  /** Live class exercises send submissions through the live endpoint instead. */
  submitOverride?: (language: CodingLanguage, source: string, idempotencyKey: string) => Promise<CodingSubmission>
  /** Live class exercises send practice runs through the live endpoint too. */
  runOverride?: (language: CodingLanguage, source: string, idempotencyKey: string) => Promise<CodingSubmission>
}

type Action = 'run' | 'submit'

/**
 * The judge workspace: problem, editor, run and submit, and results.
 * Used as a full page (/coding/:slug), inside a lesson's practice block, and
 * in a live class session.
 *
 * "Run" executes the code on the sample cases and shows the learner their own
 * output. It is not an attempt and the instructor never sees it. "Submit
 * attempt" is the graded run over every case.
 */
export function CodingWorkspace({ slug, embedded = false, submitOverride, runOverride }: CodingWorkspaceProps) {
  const [challenge, setChallenge] = useState<LearnerChallenge | null>(null)
  const [language, setLanguage] = useState<CodingLanguage>('python')
  const [source, setSource] = useState('')
  // The last graded attempt, and separately the last practice run, so a run
  // can never be mistaken for an attempt (attempts left, review, markers).
  const [submission, setSubmission] = useState<CodingSubmission | null>(null)
  const [practiceRun, setPracticeRun] = useState<CodingSubmission | null>(null)
  // Whichever of the two finished last: editor error markers follow it.
  const [lastResult, setLastResult] = useState<CodingSubmission | null>(null)
  const [loading, setLoading] = useState(true)
  // The action waiting on the judge; null when idle.
  const [busy, setBusy] = useState<Action | null>(null)
  const [error, setError] = useState('')
  const pollRef = useRef<number | undefined>()
  const editorMode = codingEditorMode()
  const draft = useCodingDraft(slug, language)
  const errors = useMemo<ErrorLocation[]>(() => {
    if (!lastResult) return []
    return lastResult.results.flatMap((result) => errorLocations(lastResult.language, result.stderr || ''))
  }, [lastResult])

  useEffect(() => {
    let active = true
    // A new challenge (for example the instructor pushing the next one in a
    // live class) must not show the previous challenge's results or errors.
    window.clearTimeout(pollRef.current)
    setSubmission(null)
    setPracticeRun(null)
    setLastResult(null)
    setBusy(null)
    setError('')
    setLoading(true)
    codingAPI.learnerChallenge(slug)
      .then(async (data) => {
        if (!active) return
        setChallenge(data)
        const first = data.allowed_languages[0]
        setLanguage(first)
        const restored = await draft.restore(first)
        if (!active) return
        setSource(restored ?? (data.starter_code[first] || ''))
      })
      .catch((reason) => active && setError(plannerError(reason)))
      .finally(() => active && setLoading(false))
    return () => { active = false; window.clearTimeout(pollRef.current) }
    // The challenge loads once per slug. Draft helpers are read from the current render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  const chooseLanguage = async (next: CodingLanguage) => {
    setLanguage(next)
    const restored = await draft.restore(next).catch(() => null)
    const fallback = challenge?.starter_code[next] || ''
    setSource(restored ?? fallback)
  }

  const edit = (value: string) => {
    setSource(value)
    draft.save(value)
  }

  const poll = async (id: number, action: Action) => {
    try {
      const next = await codingAPI.submission(id)
      setLastResult(next)
      if (action === 'run') setPracticeRun(next)
      else setSubmission(next)
      if (!terminal.has(next.status)) pollRef.current = window.setTimeout(() => void poll(id, action), 1500)
      else setBusy(null)
    } catch (reason) {
      setError(plannerError(reason))
      setBusy(null)
    }
  }

  const execute = async (action: Action) => {
    if (!source.trim()) return
    setBusy(action)
    setError('')
    // The new result replaces the previous one of the same kind.
    if (action === 'run') setPracticeRun(null)
    else setSubmission(null)
    try {
      const idempotencyKey = globalThis.crypto?.randomUUID?.() || `code-${Date.now()}-${Math.random()}`
      const queued =
        action === 'run'
          ? runOverride
            ? await runOverride(language, source, idempotencyKey)
            : await codingAPI.run(slug, language, source, idempotencyKey)
          : submitOverride
            ? await submitOverride(language, source, idempotencyKey)
            : await codingAPI.submit(slug, language, source, idempotencyKey)
      setLastResult(queued)
      if (action === 'run') setPracticeRun(queued)
      else setSubmission(queued)
      if (terminal.has(queued.status)) setBusy(null)
      else pollRef.current = window.setTimeout(() => void poll(queued.id, action), 700)
    } catch (reason) {
      setError(plannerError(reason))
      setBusy(null)
    }
  }

  const run = () => execute('run')
  const submit = () => execute('submit')

  const wrapper = embedded ? 'text-slate-100' : 'min-h-screen bg-[#080b12] text-slate-100'
  if (loading) return <div className={embedded ? 'p-6 text-slate-300' : 'min-h-screen bg-slate-950 p-8 text-slate-300'}>Loading coding workspace…</div>
  if (!challenge) return <div className={embedded ? 'p-6 text-red-300' : 'min-h-screen bg-slate-950 p-8 text-red-300'}>{error || 'Challenge not found.'}</div>
  const webChallenge = isWebChallenge(challenge.allowed_languages)
  const remaining = Math.max(0, challenge.max_attempts - challenge.attempts_used - (submission ? 1 : 0))

  return <main className={wrapper}>
    {!embedded && <header className="border-b border-white/10 bg-slate-950/90 px-4 py-3 backdrop-blur sm:px-6">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/coding" aria-label="Back to code practice" className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10"><ArrowLeft className="h-4 w-4" /></Link>
          <div><p className="text-xs font-semibold uppercase tracking-widest text-violet-400">Utporul judge</p><h1 className="font-semibold">{challenge.title}</h1></div>
        </div>
        <div className="flex gap-2 text-xs text-slate-300">
          <span className="rounded-full border border-white/10 px-3 py-1.5"><Clock3 className="mr-1 inline h-3.5 w-3.5" />{challenge.time_limit_ms} ms</span>
          <span className="rounded-full border border-white/10 px-3 py-1.5"><Cpu className="mr-1 inline h-3.5 w-3.5" />{challenge.memory_limit_mb} MB</span>
          <span className="rounded-full border border-white/10 px-3 py-1.5">{remaining} attempts left</span>
        </div>
      </div>
    </header>}

    <div className={embedded ? 'grid gap-4' : 'mx-auto grid max-w-[1600px] gap-0 lg:grid-cols-[minmax(320px,0.85fr)_minmax(500px,1.35fr)]'}>
      <section className={embedded ? 'space-y-3' : 'max-h-[calc(100vh-73px)] overflow-y-auto border-r border-white/10 p-5 sm:p-7'}>
        {embedded && <p className="text-xs text-violet-300">{remaining} attempts left</p>}
        <h2 className={embedded ? 'text-base font-semibold' : 'text-xl font-semibold'}>Problem</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-300">{challenge.problem_statement}</p>
        {challenge.input_format && <InfoBlock title="Input format" text={challenge.input_format} />}
        {challenge.output_format && <InfoBlock title="Output format" text={challenge.output_format} />}
        {challenge.constraints_text && <InfoBlock title="Constraints" text={challenge.constraints_text} />}
        <div className="mt-5 space-y-3">
          <h3 className="font-semibold">Examples</h3>
          {webChallenge && <p className="text-xs text-slate-400">Your page is checked in a browser with scripts turned off. These are the checks you can see; hidden checks also run.</p>}
          {challenge.sample_cases.map((sample, index) => {
            const check = webChallenge ? decodeCheck(sample.input_text) : null
            return <div key={sample.ordinal} className="rounded-xl border border-white/10 bg-black/25 p-4 text-sm">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{check ? 'Check' : 'Example'} {index + 1}</p>
              {check ? (
                <p className="text-emerald-300">{describeCheck(check, sample.expected_output)}</p>
              ) : (
                <>
                  <pre className="overflow-x-auto text-emerald-300"><span className="text-slate-500">Input  </span>{sample.input_text || '(empty)'}</pre>
                  <pre className="mt-2 overflow-x-auto text-violet-300"><span className="text-slate-500">Output </span>{sample.expected_output}</pre>
                </>
              )}
            </div>
          })}
        </div>
      </section>

      <section className={embedded ? 'flex flex-col' : 'flex min-h-[calc(100vh-73px)] flex-col p-4 sm:p-6'}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <select aria-label="Language" value={language} onChange={(event) => void chooseLanguage(event.target.value as CodingLanguage)} className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm">
            {challenge.allowed_languages.map((item) => <option key={item} value={item}>{languageLabels[item]}</option>)}
          </select>
          <div className="flex items-center gap-2 text-xs text-emerald-300"><ShieldCheck className="h-4 w-4" />{webChallenge ? 'Scripts off · network blocked' : 'Network disabled · isolated execution'}</div>
        </div>
        {editorMode === 'monaco' ? (
          <EditorBoundary fallback={sourceTextarea(source, edit, embedded)}>
            <Suspense fallback={sourceTextarea(source, edit, embedded)}>
              <CodeEditor
                language={language}
                value={source}
                starterCode={challenge.starter_code[language] || ''}
                onChange={edit}
                errors={lastResult?.language === language ? errors : []}
                label="Source code"
                height={embedded ? 300 : undefined}
              />
            </Suspense>
          </EditorBoundary>
        ) : (
          sourceTextarea(source, edit, embedded)
        )}
        {isWebLanguage(language) && (
          <WebPreview document={buildPreviewDocument(language, source, challenge.starter_code.html || '')} />
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500" aria-live="polite">{draftLabels[draft.status] || 'Hidden expected outputs stay on the LMS and are never sent to the runner.'}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void run()}
              disabled={busy !== null || !source.trim()}
              title="Run your code on the sample cases and see the output. This is not an attempt."
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === 'run' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {busy === 'run' ? 'Running…' : 'Run'}
            </button>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy !== null || !source.trim() || remaining <= 0}
              title="Submit your code to be graded on every case."
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === 'submit' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {busy === 'submit' ? 'Evaluating…' : 'Submit attempt'}
            </button>
          </div>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {submitOverride
            ? 'Run tries the sample cases and shows you the output. Submit attempt sends your code to your instructor.'
            : 'Run tries the sample cases and shows you the output. Submit attempt is graded on every case and uses an attempt.'}
        </p>
        {error && <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
        <PairPanel slug={slug} language={language} starterCode={challenge.starter_code[language] || ''} />
        {practiceRun && (
          <RunPanel
            run={practiceRun}
            challenge={challenge}
            webChallenge={webChallenge}
            // The output belongs to the code as it was when the learner ran it.
            stale={practiceRun.source_code.trim() !== source.trim()}
          />
        )}
        {submission && <ResultPanel submission={submission} challenge={challenge} webChallenge={webChallenge} />}
        {submission && terminal.has(submission.status) && <SubmissionReview submission={submission} />}
      </section>
    </div>
  </main>
}

/**
 * Live preview of an HTML/CSS page. The iframe sandbox has no permissions, so
 * scripts never run and the page cannot reach this app, matching the judge.
 */
function WebPreview({ document: html }: { document: string }) {
  const [shown, setShown] = useState(html)
  useEffect(() => {
    const id = window.setTimeout(() => setShown(html), 400)
    return () => window.clearTimeout(id)
  }, [html])
  return (
    <div className="mt-3">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">Preview</p>
      <iframe title="Page preview" sandbox="" srcDoc={shown} className="h-72 w-full rounded-xl border border-white/10 bg-white" />
    </div>
  )
}

/** Review for one finished submission: ask for review and read or leave line comments. */
function SubmissionReview({ submission }: { submission: CodingSubmission }) {
  const [requested, setRequested] = useState(false)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  const ask = async () => {
    setError('')
    try {
      await codingReviewAPI.requestReview(submission.id)
      setRequested(true)
    } catch (reason) {
      setError(plannerError(reason))
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setOpen((value) => !value)} className="text-sm font-semibold text-violet-200 underline">
          {open ? 'Hide review' : 'Review and comments'}
        </button>
        <button type="button" onClick={() => void ask()} disabled={requested} className="rounded-lg border border-violet-400/40 px-3 py-1.5 text-xs font-semibold text-violet-100 disabled:opacity-60">
          {requested ? 'Review requested' : 'Ask for a review'}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-red-300">{error}</p>}
      {open && <div className="mt-4"><ReviewThread submissionId={submission.id} source={submission.source_code} /></div>}
    </div>
  )
}

function sourceTextarea(value: string, onChange: (value: string) => void, embedded: boolean) {
  return <textarea aria-label="Source code" spellCheck={false} value={value} onChange={(event) => onChange(event.target.value)} className={`${embedded ? 'min-h-[260px]' : 'min-h-[430px]'} flex-1 resize-none rounded-xl border border-white/10 bg-[#0d111a] p-5 font-mono text-sm leading-6 text-slate-100 outline-none focus:border-violet-500`} />
}

/** Shows the fallback if the editor throws while loading or rendering. */
class EditorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.warn('Code editor unavailable, using the plain textarea.', error)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function InfoBlock({ title, text }: { title: string; text: string }) {
  return <div className="mt-5"><h3 className="text-sm font-semibold text-slate-100">{title}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-400">{text}</p></div>
}

const waiting = (result: CodingSubmission) => result.status === 'queued' || result.status === 'running'

const statusLabels: Record<string, string> = {
  passed: 'Passed',
  wrong_answer: 'Wrong answer',
  time_limit: 'Time limit exceeded',
  memory_limit: 'Memory limit exceeded',
  runtime_error: 'Runtime error',
  compile_error: 'Compile error',
  internal_error: 'Judge error',
}

function statusLabel(status: string): string {
  return statusLabels[status] || status.replace(/_/g, ' ')
}

function statusTone(status: string): string {
  if (status === 'passed') return 'text-emerald-300'
  if (status === 'wrong_answer') return 'text-amber-300'
  return 'text-red-300'
}

/**
 * Lines a result up with its sample case: by id when the server sent one,
 * otherwise by order among the sample results. Hidden results have no id and
 * are never passed here.
 */
function sampleForResult(
  result: CodingSubmission['results'][number],
  submission: CodingSubmission,
  challenge: LearnerChallenge,
): LearnerChallenge['sample_cases'][number] | undefined {
  if (result.test_case_id != null) return challenge.sample_cases.find((sample) => sample.id === result.test_case_id)
  const order = submission.results.filter((item) => item.visibility === 'sample')
  return challenge.sample_cases[order.indexOf(result)]
}

function OutputLine({ label, value }: { label: string; value: string }) {
  return <div className="mt-1 grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
    <span className="text-slate-500">{label}</span>
    <pre className="overflow-x-auto whitespace-pre-wrap break-words text-slate-100">{value.trim() ? value : <span className="text-slate-500">(no output)</span>}</pre>
  </div>
}

/**
 * What the learner's own code produced, case by case. The API has always
 * returned stdout and stderr for sample cases; before this existed the panel
 * only printed "Sample 1: wrong answer", so a learner could not see why.
 */
function CaseDetails({ submission, challenge, webChallenge, outputOnly = false }: { submission: CodingSubmission; challenge: LearnerChallenge; webChallenge: boolean; outputOnly?: boolean }) {
  const rows = submission.results
    .map((result, index) => ({ result, index, sample: sampleForResult(result, submission, challenge) }))
    .filter(({ result }) => result.visibility === 'sample')
  if (rows.length === 0) return null
  // A compile error (or a judge error) is the same text on every case: show it once.
  const sharedError = rows[0].result.stderr.trim() && rows.every(({ result }) => result.stderr === rows[0].result.stderr)
    ? rows[0].result.stderr
    : ''
  return <div className="mt-3 space-y-2" data-testid="case-details">
    {sharedError && <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-red-500/20 bg-black/25 p-3 text-xs text-red-300">{sharedError}</pre>}
    {rows.map(({ result, index, sample }) => {
      const check = webChallenge && sample ? decodeCheck(sample.input_text) : null
      return <div key={`${result.test_case_id}-${index}`} className="rounded-lg border border-white/10 bg-black/25 p-3 text-xs" data-testid={`case-${index + 1}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-300">{check ? 'Check' : 'Sample'} {index + 1}</span>
          {outputOnly && result.status !== 'error' && !result.stderr.trim()
            ? <span className="text-slate-300">Ran</span>
            : <span className={statusTone(result.status)}>{statusLabel(result.status)}</span>}
        </div>
        {sample && (check
          ? <p className="mt-1 text-slate-400">{describeCheck(check, sample.expected_output)}</p>
          : <OutputLine label="Input" value={sample.input_text} />)}
        {sample && result.status !== 'passed' && !check && !outputOnly && <OutputLine label="Expected" value={sample.expected_output} />}
        <OutputLine label={check ? 'Your page' : 'Your output'} value={result.actual_output} />
        {!sharedError && result.stderr.trim() && <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words text-red-300">{result.stderr}</pre>}
      </div>
    })}
  </div>
}

/** Result of a practice run: sample cases only, never an attempt. */
function RunPanel({ run, challenge, webChallenge, stale }: { run: CodingSubmission; challenge: LearnerChallenge; webChallenge: boolean; stale: boolean }) {
  const isWaiting = waiting(run)
  const passed = run.status === 'passed'
  const broke = run.status === 'error'
  // A task with no expected output has nothing to match: running it just shows what the program printed.
  const outputOnly = challenge.sample_cases.length > 0 && challenge.sample_cases.every((sample) => !sample.expected_output.trim())
  const ranFine = outputOnly && !broke && !isWaiting && run.results.length > 0 && run.results.every((result) => !result.stderr.trim())
  return <div
    data-testid="run-panel"
    className={`mt-4 rounded-xl border p-4 ${isWaiting ? 'border-sky-500/30 bg-sky-500/10' : passed || ranFine ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-amber-500/30 bg-amber-500/10'}`}
  >
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 font-semibold" aria-live="polite">
        {isWaiting ? <Loader2 className="h-5 w-5 animate-spin" /> : passed || ranFine ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
        <span>
          {isWaiting ? 'Running your code…' : ranFine ? 'Your code ran' : passed ? 'Sample cases passed' : broke ? 'Your code could not be run' : 'Output does not match the sample cases'}
        </span>
      </div>
      <span className="rounded-full border border-white/15 px-2 py-0.5 text-xs text-slate-300">Run · not an attempt</span>
    </div>
    {!isWaiting && <>
      {run.results.length > 0
        ? <>{!outputOnly && <p className="mt-2 text-sm opacity-80">Passed {run.passed_cases} of {run.total_cases} sample cases</p>}<CaseDetails submission={run} challenge={challenge} webChallenge={webChallenge} outputOnly={outputOnly} /></>
        : <p className="mt-2 text-sm opacity-80">The judge could not run your code ({statusLabel(run.error_code)}). Try again in a moment.</p>}
      <p className="mt-3 text-xs text-slate-400" data-testid="run-note">
        {stale
          ? 'Your code has changed since this run. Run it again to see the current output.'
          : 'Sample cases only. Hidden cases run when you Submit attempt.'}
      </p>
    </>}
  </div>
}

/** Result of a graded attempt. "Passed X of Y cases" is matched by the e2e suite: keep it. */
function ResultPanel({ submission, challenge, webChallenge }: { submission: CodingSubmission; challenge: LearnerChallenge; webChallenge: boolean }) {
  const isWaiting = waiting(submission)
  const passed = submission.status === 'passed'
  // Sample cases get a detail card; hidden ones only report their outcome.
  const hidden = submission.results.filter((result) => result.visibility === 'hidden')
  return <div className={`mt-4 rounded-xl border p-4 ${passed ? 'border-emerald-500/30 bg-emerald-500/10' : isWaiting ? 'border-violet-500/30 bg-violet-500/10' : 'border-red-500/30 bg-red-500/10'}`}>
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 font-semibold">{isWaiting ? <Loader2 className="h-5 w-5 animate-spin" /> : passed ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}<span className="capitalize">{submission.status.replace('_', ' ')}</span></div>
      {!isWaiting && <strong>{submission.score.toFixed(1)}%</strong>}
    </div>
    {!isWaiting && <p className="mt-2 text-sm opacity-80">Passed {submission.passed_cases} of {submission.total_cases} cases · attempt {submission.attempt_number}</p>}
    {!isWaiting && hidden.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{hidden.map((result, index) => <span key={`${result.test_case_id}-${index}`} className="rounded-full bg-black/20 px-2.5 py-1 text-xs">Hidden {index + 1}: {statusLabel(result.status)}</span>)}</div>}
    {!isWaiting && <CaseDetails submission={submission} challenge={challenge} webChallenge={webChallenge} />}
  </div>
}
