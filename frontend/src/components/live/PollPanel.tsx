import * as React from 'react'
import { Plus, X, Radio, CheckCircle2, Vote } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  listPolls, createPoll, activatePoll, closePoll, votePoll,
  type PollOut,
} from '@/api/liveClasses'

/** Student refresh, and the default. */
const POLL_POLL_INTERVAL_MS = 5_000
/** The instructor watches votes arrive, and there is one instructor per class, so refresh faster. */
export const MODERATOR_POLL_INTERVAL_MS = 3_000

/** `detail` is where FastAPI puts the reason a request was refused. */
export function pollErrorMessage(err: any, fallback: string): string {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string' && detail.trim()) return detail
  return err?.message || fallback
}

export function totalVotes(poll: PollOut): number {
  return (poll.tallies || []).reduce((sum, n) => sum + n, 0)
}

export interface LivePollsState {
  polls: PollOut[]
  loading: boolean
  error: string | null
  reload: () => Promise<void>
}

/**
 * Refresh loop shared by every poll view on a page (student banner, poll
 * panel, the instructor's tab badge). The web client cannot subscribe to the
 * backend's poll_changed channel — a browser EventSource cannot send the
 * bearer token — so it re-reads the list every few seconds (5 s for learners, 3 s for the instructor), and
 * again at once when the tab becomes visible, so a learner coming back to the
 * tab does not wait a full interval.
 *
 * A reload requested while another is in flight (e.g. right after a vote) is
 * run again once that one finishes, so post-mutation reads always see the
 * mutation.
 */
export function useLivePolls(
  classId: number,
  enabled = true,
  intervalMs: number = POLL_POLL_INTERVAL_MS,
): LivePollsState {
  const [polls, setPolls] = React.useState<PollOut[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const inFlight = React.useRef(false)
  const rerun = React.useRef(false)

  const reload = React.useCallback(async () => {
    if (inFlight.current) {
      rerun.current = true
      return
    }
    inFlight.current = true
    try {
      do {
        rerun.current = false
        try {
          const data = await listPolls(classId)
          setPolls(data)
          setError(null)
        } catch (err: any) {
          setError(pollErrorMessage(err, 'Failed to load polls'))
        } finally {
          setLoading(false)
        }
      } while (rerun.current)
    } finally {
      inFlight.current = false
    }
  }, [classId])

  React.useEffect(() => {
    if (!enabled) return
    void reload()
    const id = window.setInterval(() => void reload(), intervalMs)
    const onResume = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', onResume)
    window.addEventListener('focus', onResume)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onResume)
      window.removeEventListener('focus', onResume)
    }
  }, [reload, enabled, intervalMs])

  return { polls, loading, error, reload }
}

export interface PollPanelProps {
  classId: number
  /** Instructor console passes true — shows the create form + activate/close
   * controls. The student join page passes false — the learner sees the open
   * poll, votes, and sees results once they have voted or the poll closes. */
  isModerator?: boolean
  className?: string
  /** Controlled mode: the parent owns the refresh loop with useLivePolls and
   * passes its state down (`{...pollState}` — the prop names are the hook's
   * field names), so a page makes one request per interval instead of one
   * per component and every mutation refreshes the list that is displayed.
   * Omit to let the panel refresh itself. */
  polls?: PollOut[]
  loading?: boolean
  error?: string | null
  reload?: () => Promise<void>
}

/**
 * Poll panel for both sides of a live class. Instructors create a poll
 * (draft), activate/close it, and watch live result bars; students vote on
 * the active poll. Results refresh via the useLivePolls loop.
 */
export const PollPanel: React.FC<PollPanelProps> = ({
  classId,
  isModerator = true,
  className = '',
  polls: controlledPolls,
  loading: controlledLoading,
  error: controlledError,
  reload: controlledReload,
}) => {
  const own = useLivePolls(
    classId,
    controlledPolls === undefined,
    isModerator ? MODERATOR_POLL_INTERVAL_MS : POLL_POLL_INTERVAL_MS,
  )
  const polls = controlledPolls ?? own.polls
  const loading = controlledLoading ?? own.loading
  const loadError = controlledError === undefined ? own.error : controlledError
  const reload = controlledReload ?? own.reload

  const [actionError, setActionError] = React.useState<string | null>(null)
  const [showCreate, setShowCreate] = React.useState(false)
  const [question, setQuestion] = React.useState('')
  const [options, setOptions] = React.useState<string[]>(['', ''])
  const [submitting, setSubmitting] = React.useState(false)
  // Optimistic vote: option index the current user just tapped, keyed by
  // poll id, applied immediately (before the vote response resolves) and
  // cleared once the reloaded poll carries my_vote.
  const [optimisticVotes, setOptimisticVotes] = React.useState<Record<number, number>>({})
  const error = actionError ?? loadError

  const activePoll = polls.find((p) => p.status === 'active')
  const draftPolls = polls.filter((p) => p.status === 'draft')
  const closedPolls = polls.filter((p) => p.status === 'closed')

  const handleAddOption = () => setOptions((prev) => [...prev, ''])
  const handleRemoveOption = (idx: number) =>
    setOptions((prev) => prev.filter((_, i) => i !== idx))
  const handleOptionChange = (idx: number, value: string) =>
    setOptions((prev) => prev.map((o, i) => (i === idx ? value : o)))

  const resetForm = () => {
    setQuestion('')
    setOptions(['', ''])
    setShowCreate(false)
  }

  const handleCreate = async (e: React.FormEvent, launch = false) => {
    e.preventDefault()
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean)
    if (!question.trim() || cleanOptions.length < 2) return
    setSubmitting(true)
    setActionError(null)
    try {
      const created = await createPoll(classId, { question: question.trim(), options: cleanOptions })
      // "Launch now" goes live in one step: a draft is invisible to learners.
      if (launch) await activatePoll(classId, created.id)
      resetForm()
      await reload()
    } catch (err: any) {
      setActionError(pollErrorMessage(err, 'Failed to create poll'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleActivate = async (pollId: number) => {
    setActionError(null)
    try {
      await activatePoll(classId, pollId)
      await reload()
    } catch (err: any) {
      setActionError(pollErrorMessage(err, 'Failed to activate poll'))
    }
  }

  const handleClose = async (pollId: number) => {
    setActionError(null)
    try {
      await closePoll(classId, pollId)
      await reload()
    } catch (err: any) {
      setActionError(pollErrorMessage(err, 'Failed to close poll'))
    }
  }

  const handleVote = async (poll: PollOut, optionIndex: number) => {
    setActionError(null)
    setOptimisticVotes((prev) => ({ ...prev, [poll.id]: optionIndex }))
    try {
      await votePoll(classId, poll.id, optionIndex)
    } catch (err: any) {
      setActionError(pollErrorMessage(err, 'Failed to submit vote'))
    } finally {
      // Reload before dropping the optimistic mark so the checkmark does not
      // flicker off between the vote landing and the list refreshing.
      await reload()
      setOptimisticVotes((prev) => {
        const next = { ...prev }
        delete next[poll.id]
        return next
      })
    }
  }

  const empty =
    !activePoll && draftPolls.length === 0 && closedPolls.length === 0

  return (
    <div className={`flex flex-col gap-4 ${className}`} data-testid="poll-panel">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-secondary-900">
          <Vote className="h-4 w-4" aria-hidden />
          Polls
        </h3>
        {isModerator && !showCreate && (
          <Button size="sm" variant="outline" onClick={() => setShowCreate(true)}>
            <Plus className="h-3.5 w-3.5 mr-1" /> New poll
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs text-danger-600 bg-danger-50 border border-danger-200 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      {isModerator && showCreate && (
        <form onSubmit={handleCreate} className="rounded-lg border border-slate-200 p-3 space-y-2 bg-slate-50">
          <input
            type="text"
            placeholder="Question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            required
          />
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                placeholder={`Option ${idx + 1}`}
                value={opt}
                onChange={(e) => handleOptionChange(idx, e.target.value)}
                className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
              {options.length > 2 && (
                <button
                  type="button"
                  onClick={() => handleRemoveOption(idx)}
                  className="text-slate-400 hover:text-danger-500"
                  aria-label="Remove option"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={handleAddOption}
              className="text-xs text-primary-600 hover:text-primary-700 font-medium"
            >
              + Add option
            </button>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={resetForm}>
                Cancel
              </Button>
              <Button type="submit" size="sm" variant="outline" disabled={submitting}>
                Save draft
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={submitting}
                onClick={(e) => void handleCreate(e, true)}
              >
                Launch now
              </Button>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-xs text-slate-400">Loading polls…</p>
      ) : (
        <div className="flex flex-col gap-3">
          {activePoll && (
            <PollCard
              key={activePoll.id}
              poll={activePoll}
              isModerator={isModerator}
              optimisticIndex={optimisticVotes[activePoll.id]}
              onActivate={handleActivate}
              onClose={handleClose}
              onVote={handleVote}
            />
          )}
          {draftPolls.map((poll) => (
            <PollCard
              key={poll.id}
              poll={poll}
              isModerator={isModerator}
              optimisticIndex={optimisticVotes[poll.id]}
              onActivate={handleActivate}
              onClose={handleClose}
              onVote={handleVote}
            />
          ))}
          {closedPolls.length > 0 && !isModerator && (
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Earlier polls</p>
          )}
          {closedPolls.map((poll) => (
            <PollCard
              key={poll.id}
              poll={poll}
              isModerator={isModerator}
              optimisticIndex={optimisticVotes[poll.id]}
              onActivate={handleActivate}
              onClose={handleClose}
              onVote={handleVote}
            />
          ))}
          {empty && (
            <p className="text-xs text-slate-400">
              {isModerator
                ? 'No polls yet.'
                : 'No poll is open right now. A poll your instructor launches will appear here.'}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Slim strip above the video stage telling a learner a poll is open. The
 * poll panel itself sits under a 70vh stage, so without this a poll can
 * launch entirely below the fold and go unnoticed.
 */
export const PollBanner: React.FC<{ poll: PollOut; onViewPoll: () => void }> = ({ poll, onViewPoll }) => (
  <div
    role="status"
    data-testid="poll-banner"
    className="flex items-center justify-between gap-3 rounded-lg border border-primary-100 bg-primary-50 px-3 py-2 text-sm"
  >
    <span className="flex min-w-0 items-center gap-2">
      <Radio className="h-4 w-4 flex-shrink-0 animate-pulse text-primary-600" aria-hidden />
      <span className="truncate text-secondary-900">
        <span className="font-semibold text-primary-700">Live poll: </span>
        {poll.question}
      </span>
    </span>
    <Button size="sm" onClick={onViewPoll}>
      Vote now
    </Button>
  </div>
)

const STATUS_BADGE: Record<PollOut['status'], { label: string; variant: 'success' | 'secondary' | 'neutral' }> = {
  active: { label: 'Live', variant: 'success' },
  draft: { label: 'Draft', variant: 'secondary' },
  closed: { label: 'Closed', variant: 'neutral' },
}

function optionTally(poll: PollOut, index: number): { count: number; pct: number } {
  const tallies = poll.tallies || []
  const count = tallies[index] || 0
  const total = tallies.reduce((sum, n) => sum + n, 0)
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  return { count, pct }
}

const PollCard: React.FC<{
  poll: PollOut
  isModerator: boolean
  optimisticIndex?: number
  onActivate: (pollId: number) => void
  onClose: (pollId: number) => void
  onVote: (poll: PollOut, optionIndex: number) => void
}> = ({ poll, isModerator, optimisticIndex, onActivate, onClose, onVote }) => {
  const badge = STATUS_BADGE[poll.status]
  const selectedIndex = optimisticIndex ?? poll.my_vote ?? null
  const voted = poll.my_vote != null
  // Learners see tallies only once their own vote is in (or the poll has
  // closed), so live results do not steer votes that are still being cast.
  const showResults =
    isModerator || (poll.show_results && (voted || poll.status === 'closed'))
  const canVote = !isModerator && poll.status === 'active' && !voted

  let learnerNote: React.ReactNode = null
  if (!isModerator) {
    if (poll.status === 'active' && !voted) {
      learnerNote = 'Tap an option to vote.'
    } else if (poll.status === 'active' && voted) {
      learnerNote = poll.show_results ? 'Vote recorded.' : 'Vote recorded. Results are hidden for this poll.'
    } else if (poll.status === 'closed' && !voted) {
      learnerNote = 'This poll has closed.'
    }
  }
  // A poll is created as a draft that students cannot see; say so, or an
  // instructor who only clicks "Create" reasonably assumes it went live.
  const moderatorNote =
    isModerator && poll.status === 'draft'
      ? "Students can't see this poll until you launch it."
      : null

  return (
    <div className="rounded-lg border border-slate-200 p-3" data-testid={`poll-card-${poll.id}`}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="text-sm font-medium text-secondary-900 flex-1">{poll.question}</p>
        <Badge variant={badge.variant} className="flex-shrink-0">
          {poll.status === 'active' && <Radio className="h-3 w-3 mr-1 inline animate-pulse" />}
          {badge.label}
        </Badge>
      </div>

      <div className="space-y-1.5">
        {poll.options.map((opt, idx) => {
          const { count, pct } = optionTally(poll, idx)
          const isSelected = selectedIndex === idx
          return (
            <button
              key={idx}
              type="button"
              disabled={!canVote}
              aria-pressed={isSelected}
              onClick={() => onVote(poll, idx)}
              className={`w-full text-left relative rounded-md border px-2.5 py-1.5 text-xs overflow-hidden transition-colors ${
                isSelected ? 'border-primary-400' : 'border-slate-200'
              } ${canVote ? 'hover:bg-slate-50 cursor-pointer' : 'cursor-default'}`}
            >
              {showResults && (
                <span
                  className="absolute inset-y-0 left-0 bg-primary-100"
                  style={{ width: `${pct}%` }}
                  aria-hidden
                />
              )}
              <span className="relative flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-primary-600" />}
                  {opt}
                </span>
                {showResults && (
                  <span className="text-slate-500 flex-shrink-0">{count} ({pct}%)</span>
                )}
              </span>
            </button>
          )
        })}
      </div>

      {learnerNote && (
        <p className="mt-2 text-xs text-slate-500" data-testid="poll-learner-note">
          {learnerNote}
        </p>
      )}
      {moderatorNote && <p className="mt-2 text-xs text-slate-500">{moderatorNote}</p>}

      {isModerator && (
        <div className="flex items-center justify-end gap-2 mt-2">
          {poll.status !== 'draft' && (
            <span className="text-xs text-slate-500 mr-auto">{totalVotes(poll)} votes</span>
          )}
          {poll.status === 'draft' && (
            <Button size="sm" variant="outline" onClick={() => onActivate(poll.id)}>
              Launch
            </Button>
          )}
          {poll.status === 'active' && (
            <Button size="sm" variant="outline" onClick={() => onClose(poll.id)}>
              Close
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export default PollPanel
