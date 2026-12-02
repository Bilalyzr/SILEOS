import { api } from './axios'
import type { CodingLanguage, CodingSubmission, LearnerChallenge } from './coding'

export interface LiveCodingChallenge {
  id: number
  class_id: number
  challenge_id: number
  challenge_slug: string
  challenge_title: string
  /** Typed by the instructor during the class (not from Coding Studio). */
  quick?: boolean
  /** False = no expected output, so runs are shown rather than marked. */
  expects_output?: boolean
  /** False = the challenge has no sample case, so a learner's Run cannot execute it. */
  runnable?: boolean
  status: 'open' | 'closed'
  graded: boolean
  instructions: string
  pushed_at: string | null
  closed_at: string | null
  solution_revealed: boolean
  /** Null for learners until the instructor reveals it. */
  model_solution: string | null
}

export interface LiveBoardRow {
  user_id: number
  learner_name: string
  best_score: number
  passed: boolean
  attempts: number
  total_ms: number
  peak_memory_kb: number
  rank: number
  /** Instructors only: the learner's most recent run. */
  latest_language?: string
  latest_code?: string
  latest_output?: string
  latest_error?: string
  latest_outcome?: 'passed' | 'failed' | 'ran' | 'error'
}

export interface LiveBoard {
  live_id: number
  status: 'open' | 'closed'
  graded: boolean
  pending_submissions: number
  expects_output?: boolean
  summary: { learners_submitted: number; learners_passed: number }
  /** Instructors only. */
  rows?: LiveBoardRow[]
  /** Learners only. */
  my_row?: LiveBoardRow | null
}

export interface LiveChallengePush {
  challenge_id: number
  graded: boolean
  instructions: string
  model_solution: string
}

export interface LiveQuickPush {
  title: string
  problem: string
  language: 'python' | 'javascript' | 'typescript' | 'java' | 'cpp' | 'c'
  starter_code: string
  sample_input: string
  expected_output: string
  graded: boolean
  model_solution: string
}

export interface LearnerLiveChallenge {
  live: LiveCodingChallenge
  challenge: LearnerChallenge
}

export interface LiveSubmitResult {
  live_id: number
  counts_for_grade: boolean
  submission: CodingSubmission
}

export const liveCodingAPI = {
  list: async (classId: number) =>
    (await api.get<LiveCodingChallenge[]>(`/live/classes/${classId}/coding-challenges`)).data,
  push: async (classId: number, body: LiveChallengePush) =>
    (await api.post<LiveCodingChallenge>(`/live/classes/${classId}/coding-challenges`, body)).data,
  pushQuick: async (classId: number, body: LiveQuickPush) =>
    (await api.post<LiveCodingChallenge>(`/live/classes/${classId}/coding-challenges/quick`, body)).data,
  close: async (liveId: number) =>
    (await api.post<LiveCodingChallenge>(`/live/coding-challenges/${liveId}/close`)).data,
  reveal: async (liveId: number) =>
    (await api.post<LiveCodingChallenge>(`/live/coding-challenges/${liveId}/reveal`)).data,
  learnerView: async (liveId: number) =>
    (await api.get<LearnerLiveChallenge>(`/live/coding-challenges/${liveId}`)).data,
  submit: async (liveId: number, language: CodingLanguage, sourceCode: string, idempotencyKey: string) =>
    (await api.post<LiveSubmitResult>(`/live/coding-challenges/${liveId}/submissions`, {
      language,
      source_code: sourceCode,
      idempotency_key: idempotencyKey,
    })).data,
  /** Run the code on the sample cases and return the output. Not a
   *  submission: nothing reaches the instructor's results board. */
  run: async (liveId: number, language: CodingLanguage, sourceCode: string, idempotencyKey: string) =>
    (await api.post<LiveSubmitResult>(`/live/coding-challenges/${liveId}/run`, {
      language,
      source_code: sourceCode,
      idempotency_key: idempotencyKey,
    })).data,
  board: async (liveId: number) =>
    (await api.get<LiveBoard>(`/live/coding-challenges/${liveId}/board`)).data,
}
