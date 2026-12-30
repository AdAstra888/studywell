/**
 * StudyWell v2 REST API client (same-origin /api/v1 with HttpOnly cookie auth).
 * Gracefully degrades when /api/v1/health is unavailable (static standalone mode).
 */

import type {
  ActivityRecord,
  AuthMeResponse,
  AuthResponse,
  AuthUser,
  DailyStats,
  ExerciseCategory,
  ExerciseItem,
  RecordSource,
  ReminderAction,
  ReminderLog,
  StudySession,
  StudySessionStatus,
  UserFeedback,
  UserSetting,
} from '@/types/studywell'

export class ApiClientError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = code
  }
}

type DisabledHandler = (message: string) => void
type ConnectivityHandler = (connected: boolean, message?: string) => void

let disabledHandler: DisabledHandler | null = null
let connectivityHandler: ConnectivityHandler | null = null

export const SERVICE_UNAVAILABLE_MESSAGE =
  '服务暂不可用，本次操作未保存，请检查本地服务是否运行后重试'
export const BACKEND_OFFLINE_BANNER_MESSAGE =
  '无法连接本地后端服务，当前处于只读/离线告警状态，操作不会保存'

export type RuntimeEntryMode = 'backend' | 'static'

/** Read explicit runtime entry marker injected by FastAPI (absent in static builds). */
export function detectRuntimeEntry(): RuntimeEntryMode {
  if (typeof document === 'undefined') return 'static'
  const meta = document.querySelector('meta[name="studywell-runtime"]')
  return meta?.getAttribute('content') === 'backend' ? 'backend' : 'static'
}

export function setAccountDisabledHandler(handler: DisabledHandler | null): void {
  disabledHandler = handler
}

export function setConnectivityHandler(handler: ConnectivityHandler | null): void {
  connectivityHandler = handler
}

async function requestJson<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number; suppressDisabledHook?: boolean } = {}
): Promise<T> {
  const { timeoutMs = 8000, suppressDisabledHook = false, headers, ...rest } = options
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)

  try {
    let res: Response
    try {
      res = await fetch(path, {
        ...rest,
        credentials: 'include',
        signal: controller.signal,
        headers: {
          ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
          ...(headers ?? {}),
        },
      })
    } catch {
      connectivityHandler?.(false, SERVICE_UNAVAILABLE_MESSAGE)
      throw new ApiClientError(0, 'SERVICE_UNAVAILABLE', SERVICE_UNAVAILABLE_MESSAGE)
    }

    if (res.status >= 500) {
      connectivityHandler?.(false, SERVICE_UNAVAILABLE_MESSAGE)
      throw new ApiClientError(res.status, 'SERVICE_UNAVAILABLE', SERVICE_UNAVAILABLE_MESSAGE)
    }

    connectivityHandler?.(true)

    if (res.status === 204) {
      return undefined as T
    }

    const contentType = res.headers.get('content-type') ?? ''
    const isJson = contentType.includes('application/json')
    const data = isJson ? await res.json().catch(() => null) : null

    if (!res.ok) {
      const code = data?.error?.code ?? `HTTP_${res.status}`
      const message = data?.error?.message ?? '请求失败，请稍后重试'
      if (res.status === 403 && code === 'ACCOUNT_DISABLED' && !suppressDisabledHook) {
        disabledHandler?.(message)
      }
      throw new ApiClientError(res.status, code, message)
    }

    return data as T
  } finally {
    window.clearTimeout(timer)
  }
}

/** Detect whether the FastAPI backend is reachable on the same origin. */
export async function checkBackendHealth(timeoutMs = 1500): Promise<boolean> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch('/api/v1/health', {
      method: 'GET',
      credentials: 'include',
      signal: controller.signal,
    })
    if (!res.ok) return false
    const data = (await res.json().catch(() => null)) as { status?: string } | null
    return data?.status === 'ok'
  } catch {
    return false
  } finally {
    window.clearTimeout(timer)
  }
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export function getAuthMe(options?: { suppressDisabledHook?: boolean }): Promise<AuthMeResponse> {
  return requestJson<AuthMeResponse>('/api/v1/auth/me', {
    suppressDisabledHook: options?.suppressDisabledHook ?? false,
  })
}

export function registerAccount(payload: {
  username: string
  password: string
  displayName?: string
}): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
    suppressDisabledHook: true,
  })
}

export function loginAccount(payload: {
  username: string
  password: string
}): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
    suppressDisabledHook: true,
  })
}

export function logoutAccountApi(): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/v1/auth/logout', {
    method: 'POST',
    suppressDisabledHook: true,
  })
}

// ---------------------------------------------------------------------------
// Settings & Exercises
// ---------------------------------------------------------------------------

export function getUserSetting(userId: string): Promise<UserSetting> {
  return requestJson<UserSetting>(`/api/v1/users/${encodeURIComponent(userId)}/setting`)
}

export function putUserSetting(
  userId: string,
  payload: {
    normalFocusMinutes: number
    normalSnoozeMinutes: number
    demoFocusSeconds: number
    demoSnoozeSeconds: number
    reminderEnabled: boolean
    soundEnabled: boolean
  }
): Promise<UserSetting> {
  return requestJson<UserSetting>(`/api/v1/users/${encodeURIComponent(userId)}/setting`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function listExercises(): Promise<ExerciseItem[]> {
  return requestJson<ExerciseItem[]>('/api/v1/exercises')
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export function listSessions(userId: string, source: RecordSource): Promise<StudySession[]> {
  const qs = new URLSearchParams({ userId, source })
  return requestJson<StudySession[]>(`/api/v1/sessions?${qs.toString()}`)
}

export function createSessionApi(
  payload: {
    id: string
    userId: string
    source: RecordSource
    status: StudySessionStatus
    plannedFocusSeconds: number
    elapsedFocusSeconds: number
    startedAt: string | null
    endedAt?: string | null
  },
  options?: { keepalive?: boolean }
): Promise<StudySession> {
  return requestJson<StudySession>('/api/v1/sessions', {
    method: 'POST',
    body: JSON.stringify(payload),
    keepalive: options?.keepalive,
  })
}

export function patchSessionApi(
  sessionId: string,
  patch: {
    status?: StudySessionStatus
    elapsedFocusSeconds?: number
    startedAt?: string | null
    endedAt?: string | null
  },
  options?: { keepalive?: boolean }
): Promise<StudySession> {
  return requestJson<StudySession>(`/api/v1/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
    keepalive: options?.keepalive,
  })
}

export function deleteSessionApi(sessionId: string): Promise<void> {
  return requestJson<void>(`/api/v1/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  })
}

// ---------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------

export function listReminders(userId: string, source: RecordSource): Promise<ReminderLog[]> {
  const qs = new URLSearchParams({ userId, source })
  return requestJson<ReminderLog[]>(`/api/v1/reminders?${qs.toString()}`)
}

export function createReminderApi(payload: {
  id: string
  userId: string
  sessionId: string
  source: RecordSource
  roundNo: number
  attemptNo: number
  action: ReminderAction
  triggeredAt: string
  respondedAt: string
}): Promise<ReminderLog> {
  return requestJson<ReminderLog>('/api/v1/reminders', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function deleteReminderApi(reminderId: string): Promise<void> {
  return requestJson<void>(`/api/v1/reminders/${encodeURIComponent(reminderId)}`, {
    method: 'DELETE',
  })
}

// ---------------------------------------------------------------------------
// Activities
// ---------------------------------------------------------------------------

export function listActivities(userId: string, source: RecordSource): Promise<ActivityRecord[]> {
  const qs = new URLSearchParams({ userId, source })
  return requestJson<ActivityRecord[]>(`/api/v1/activities?${qs.toString()}`)
}

export function createActivityApi(payload: {
  id: string
  userId: string
  source: RecordSource
  sessionId: string | null
  reminderId: string | null
  exerciseId: string
  exerciseTitle: string
  startedAt: string
  completedAt: string | null
  durationSeconds: number
}): Promise<ActivityRecord> {
  return requestJson<ActivityRecord>('/api/v1/activities', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function patchActivityApi(
  activityId: string,
  patch: {
    exerciseId?: string
    exerciseTitle?: string
    startedAt?: string
    completedAt?: string | null
    durationSeconds?: number
  }
): Promise<ActivityRecord> {
  return requestJson<ActivityRecord>(`/api/v1/activities/${encodeURIComponent(activityId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export function deleteActivityApi(activityId: string): Promise<void> {
  return requestJson<void>(`/api/v1/activities/${encodeURIComponent(activityId)}`, {
    method: 'DELETE',
  })
}

// ---------------------------------------------------------------------------
// Stats, Feedbacks & Reset
// ---------------------------------------------------------------------------

export function getDailyStatsApi(
  userId: string,
  source: RecordSource,
  from?: string,
  to?: string
): Promise<DailyStats[]> {
  const qs = new URLSearchParams({ userId, source })
  if (from) qs.set('from', from)
  if (to) qs.set('to', to)
  return requestJson<DailyStats[]>(`/api/v1/stats/daily?${qs.toString()}`)
}

export function listFeedbacksApi(userId: string, source: RecordSource): Promise<UserFeedback[]> {
  const qs = new URLSearchParams({ userId, source })
  return requestJson<UserFeedback[]>(`/api/v1/feedbacks?${qs.toString()}`)
}

export function createFeedbackApi(payload: {
  id?: string
  userId: string | null
  source: RecordSource
  rating: number | null
  content: string
}): Promise<UserFeedback> {
  return requestJson<UserFeedback>('/api/v1/feedbacks', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export type DemoDataState = 'uninitialized' | 'seeded' | 'cleared'

export function getDemoStateApi(
  userId: string
): Promise<{ userId: string; demoDataState: DemoDataState }> {
  return requestJson<{ userId: string; demoDataState: DemoDataState }>(
    `/api/v1/users/${encodeURIComponent(userId)}/demo-state`
  )
}

export function resetUserDataApi(
  userId: string,
  source: RecordSource,
  action: 'reseed' | 'clear'
): Promise<{ ok: boolean; source: RecordSource; action: string }> {
  return requestJson<{ ok: boolean; source: RecordSource; action: string }>(
    `/api/v1/users/${encodeURIComponent(userId)}/data/reset`,
    {
      method: 'POST',
      body: JSON.stringify({ source, action }),
    }
  )
}

// ---------------------------------------------------------------------------
// Admin Endpoints
// ---------------------------------------------------------------------------

export function adminListUsersApi(): Promise<AuthUser[]> {
  return requestJson<AuthUser[]>('/api/v1/admin/users')
}

export function adminUpdateUserStatusApi(userId: string, isActive: boolean): Promise<AuthUser> {
  return requestJson<AuthUser>(`/api/v1/admin/users/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  })
}

export function adminListExercisesApi(): Promise<ExerciseItem[]> {
  return requestJson<ExerciseItem[]>('/api/v1/admin/exercises')
}

export function adminCreateExerciseApi(payload: {
  id?: string
  title: string
  category: ExerciseCategory
  durationSeconds: number
  demoDurationSeconds: number
  sceneTip: string
  steps: string[]
  benefit: string
  isBuiltIn?: boolean
}): Promise<ExerciseItem> {
  return requestJson<ExerciseItem>('/api/v1/admin/exercises', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function adminUpdateExerciseApi(
  exerciseId: string,
  patch: Partial<{
    title: string
    category: ExerciseCategory
    durationSeconds: number
    demoDurationSeconds: number
    sceneTip: string
    steps: string[]
    benefit: string
  }>
): Promise<ExerciseItem> {
  return requestJson<ExerciseItem>(`/api/v1/admin/exercises/${encodeURIComponent(exerciseId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export function adminDeleteExerciseApi(exerciseId: string): Promise<void> {
  return requestJson<void>(`/api/v1/admin/exercises/${encodeURIComponent(exerciseId)}`, {
    method: 'DELETE',
  })
}

export function adminListFeedbacksApi(source?: RecordSource): Promise<UserFeedback[]> {
  const qs = source ? `?${new URLSearchParams({ source }).toString()}` : ''
  return requestJson<UserFeedback[]>(`/api/v1/admin/feedbacks${qs}`)
}

export function adminDeleteFeedbackApi(feedbackId: string): Promise<void> {
  return requestJson<void>(`/api/v1/admin/feedbacks/${encodeURIComponent(feedbackId)}`, {
    method: 'DELETE',
  })
}
