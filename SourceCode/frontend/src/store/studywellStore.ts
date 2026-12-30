import { computed, ref } from 'vue'
import {
  EXERCISE_CATEGORY_LABELS,
  type ActivityRecord,
  type AppMode,
  type AuthUser,
  type DailyStats,
  type ExerciseCategory,
  type ExerciseItem,
  type ReminderAction,
  type ReminderLog,
  type StudySession,
  type UserFeedback,
  type UserSetting,
} from '@/types/studywell'
import {
  DEFAULT_DEMO_SETTINGS,
  DEFAULT_EXERCISES,
  DEMO_STORAGE_PREFIX,
  DEMO_USER_ID,
  INITIAL_DEMO_RECORDS,
  INITIAL_DEMO_REMINDERS,
  INITIAL_DEMO_SESSIONS,
  NORMAL_STORAGE_PREFIX,
  NORMAL_USER_ID,
} from '@/data/mockData'
import {
  ApiClientError,
  BACKEND_OFFLINE_BANNER_MESSAGE,
  SERVICE_UNAVAILABLE_MESSAGE,
  type RuntimeEntryMode,
  checkBackendHealth,
  createActivityApi,
  createFeedbackApi,
  createReminderApi,
  createSessionApi,
  deleteActivityApi,
  deleteReminderApi,
  deleteSessionApi,
  detectRuntimeEntry,
  getAuthMe,
  getDailyStatsApi,
  getDemoStateApi,
  getUserSetting,
  listActivities,
  listExercises,
  listFeedbacksApi,
  listReminders,
  listSessions,
  loginAccount,
  logoutAccountApi,
  patchActivityApi,
  patchSessionApi,
  putUserSetting,
  registerAccount,
  resetUserDataApi,
  setAccountDisabledHandler,
  setConnectivityHandler,
} from '@/api/client'
import { useToast } from '@/composables/useToast'
import { playReminderChime, unlockReminderAudio } from '@/utils/sound'

export type TimerUiPhase = 'idle' | 'running' | 'paused' | 'reminding' | 'snoozed' | 'exercising'

export interface ActiveReminderState {
  sessionId: string
  roundNo: number
  attemptNo: number
  triggeredAt: string
  recommendedExerciseId: string
  reasonText: string
}

export interface ActiveExerciseSessionState {
  actionKey: string
  sessionId: string | null
  reminderId: string | null
  exercise: ExerciseItem
  startedAt: string
  totalSeconds: number
  remainingSeconds: number
  paused: boolean
  confirmed: boolean
}

export const CATEGORY_STYLE_META: Record<
  ExerciseCategory,
  { label: string; color: string; bgClass: string; textClass: string }
> = {
  cervical: {
    label: EXERCISE_CATEGORY_LABELS.cervical,
    color: '#d98252',
    bgClass: 'bg-emerald-50 border-emerald-200',
    textClass: 'text-emerald-700',
  },
  eye: {
    label: EXERCISE_CATEGORY_LABELS.eye,
    color: '#6489b5',
    bgClass: 'bg-sky-50 border-sky-200',
    textClass: 'text-sky-700',
  },
  shoulder: {
    label: EXERCISE_CATEGORY_LABELS.shoulder,
    color: '#c96c4c',
    bgClass: 'bg-amber-50 border-amber-200',
    textClass: 'text-amber-700',
  },
  wrist: {
    label: EXERCISE_CATEGORY_LABELS.wrist,
    color: '#9680bc',
    bgClass: 'bg-violet-50 border-violet-200',
    textClass: 'text-violet-700',
  },
  ankle: {
    label: EXERCISE_CATEGORY_LABELS.ankle,
    color: '#4a8b78',
    bgClass: 'bg-teal-50 border-teal-200',
    textClass: 'text-teal-700',
  },
  breathing: {
    label: EXERCISE_CATEGORY_LABELS.breathing,
    color: '#c77d8d',
    bgClass: 'bg-rose-50 border-rose-200',
    textClass: 'text-rose-700',
  },
}

const ACTIVE_MODE_KEY = 'studywell_active_mode_v1'
const LOCAL_EXERCISE_PREVIEW_KEY = 'studywell_local_exercise_preview_v1'
const DISABLED_ACCOUNT_TOAST = '当前账号已被管理员禁用，已退出登录'
const ORIGINAL_PAGE_TITLE =
  (typeof document !== 'undefined' && document.title) ||
  'StudyWell（学憩）— 大学生自习健康管理系统'
const ALERT_PAGE_TITLE = '【该休息啦】StudyWell（学憩）'

type PersistedTimerPhase = 'running' | 'paused' | 'reminding' | 'snoozed'

interface PersistedTimerState {
  version: 1
  mode: AppMode
  userId: string
  phase: PersistedTimerPhase
  sessionId: string
  session: StudySession
  plannedSeconds: number
  elapsedBeforeRunSeconds: number
  startedRunAtMs: number | null
  targetEndAtMs: number | null
  remainingSecondsWhenPaused: number | null
  activeReminder: ActiveReminderState | null
  ownerTabId?: string | null
  popupShownOnce?: boolean
  needsBackendPauseSync?: boolean
  needsBackendCreateSync?: boolean
  updatedAtMs: number
}

interface ReminderClaimRecord {
  claimedAt: number
  triggeredAt: string
  ownerTabId?: string
}

interface LocalExercisePreviewOverlay {
  custom: ExerciseItem[]
  overrides: Record<string, ExerciseItem>
  hiddenIds: string[]
}

function prefixFor(targetMode: AppMode): string {
  return targetMode === 'demo' ? DEMO_STORAGE_PREFIX : NORMAL_STORAGE_PREFIX
}

function guestUserIdFor(targetMode: AppMode): string {
  return targetMode === 'demo' ? DEMO_USER_ID : NORMAL_USER_ID
}

function keyFor(
  targetMode: AppMode,
  bucket: 'settings' | 'sessions' | 'reminders' | 'activities' | 'feedbacks'
): string {
  return `${prefixFor(targetMode)}${bucket}`
}

/** Convert ISO string or Date to Asia/Shanghai (UTC+8) natural day string YYYY-MM-DD */
export function toShanghaiDateKey(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input
  const shanghaiMs = date.getTime() + 8 * 60 * 60 * 1000
  return new Date(shanghaiMs).toISOString().slice(0, 10)
}

/** Build continuous YYYY-MM-DD array for last N days ending today (Asia/Shanghai UTC+8) */
export function getRecentShanghaiDates(days = 7): string[] {
  const nowMs = Date.now()
  const result: string[] = []
  for (let i = days - 1; i >= 0; i--) {
    const ms = nowMs - i * 24 * 60 * 60 * 1000
    result.push(toShanghaiDateKey(new Date(ms)))
  }
  return result
}

export function formatSecondsClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function formatFocusDurationLabel(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0 分钟'
  if (totalSeconds < 60) return `${totalSeconds} 秒`
  const mins = Math.round(totalSeconds / 60)
  return `${mins} 分钟`
}

export function formatRateDisplay(rate: number | null): string {
  if (rate === null || Number.isNaN(rate)) return '暂无数据'
  return `${(rate * 100).toFixed(1)}%`
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function clone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T
}

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeRaw(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignore storage quota issues
  }
}

function removeRaw(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Ignore storage issues
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

function readJsonStrict<T>(key: string, fallback: T): T {
  const raw = readRaw(key)
  if (raw === null) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function defaultSettingsFor(targetMode: AppMode, userIdOverride?: string): UserSetting {
  return {
    ...DEFAULT_DEMO_SETTINGS,
    userId: userIdOverride ?? guestUserIdFor(targetMode),
    updatedAt: new Date().toISOString(),
  }
}

function loadInitialMode(): AppMode {
  const saved = readRaw(ACTIVE_MODE_KEY)
  if (saved === 'demo' || saved === 'normal') return saved
  return 'demo'
}

// ---------------------------------------------------------------------------
// Singleton Reactive State
// ---------------------------------------------------------------------------

// Explicit runtime entry: 'backend' when served by FastAPI (NEVER falls back to static!),
// 'static' when opened as standalone static build (e.g. GitHub Pages).
const runtimeEntry = ref<RuntimeEntryMode>(detectRuntimeEntry())
const backendAvailable = computed(() => runtimeEntry.value === 'backend')
const backendChecked = ref<boolean>(false)
const backendOnline = ref<boolean>(false)
const backendDisconnected = computed(
  () => backendAvailable.value && backendChecked.value && !backendOnline.value
)
const backendErrorMessage = ref<string>('')
const isHydrating = ref<boolean>(false)
const isSwitchingMode = ref<boolean>(false)
const pendingSwitch = ref<{ target: AppMode; wasRunning: boolean } | null>(null)
const lastModeSwitchRestoredParked = ref<boolean>(false)
let modeSwitchConfirmInFlight = false
let skipAndContinueInFlight = false

const authUser = ref<AuthUser | null>(null)
const isAdmin = computed(() => authUser.value?.role === 'admin')

const mode = ref<AppMode>(loadInitialMode())
const settings = ref<UserSetting>(defaultSettingsFor(mode.value))
const sessions = ref<StudySession[]>([])
const reminders = ref<ReminderLog[]>([])
const activities = ref<ActivityRecord[]>([])
const feedbacks = ref<UserFeedback[]>([])
const serverExercises = ref<ExerciseItem[]>([])
const serverDailyStats7d = ref<DailyStats[] | null>(null)

// Built-in exercises remain read-only (`DEFAULT_EXERCISES`), local preview overlay adds local-only CRUD
const exerciseOverlay = ref<LocalExercisePreviewOverlay>({
  custom: [],
  overrides: {},
  hiddenIds: [],
})

// Timer & Reminder state machine
const phase = ref<TimerUiPhase>('idle')
const currentSession = ref<StudySession | null>(null)
const focusRemainingSeconds = ref<number>(10)
const snoozeRemainingSeconds = ref<number>(0)
const activeReminder = ref<ActiveReminderState | null>(null)
const activeExerciseSession = ref<ActiveExerciseSessionState | null>(null)
const reminderPopupVisible = ref<boolean>(false)

// Ephemeral per-tab identity (regenerated on every F5 reload and every new tab)
const TAB_ID = makeId('tab')

// In-memory action locks for anti-duplicate rapid click protection & re-entrancy guards
const committedReminderKeys = new Set<string>()
const committedActivityActionKeys = new Set<string>()
const inFlightActivityKeys = new Set<string>()
const inFlightReminderKeys = new Set<string>()
const inFlightClaimKeys = new Set<string>()
const pendingCreateSessionIds = new Set<string>()
const sessionSyncQueues = new Map<string, Promise<void>>()

let tickId: number | null = null
const booting = ref(true)
let settingsQueue = Promise.resolve()
let localLockQueue = Promise.resolve()
let initialized = false
let bootPromise: Promise<void> | null = null
let hydrateSeq = 0
let modeSwitchSeq = 0
let handlingDisabledAccount = false
let startingFocusInFlight = false
let isPageUnloading = false

// Wall-clock timing metadata (kept in sync with localStorage persisted timer state)
let runTargetEndAtMs: number | null = null
let runPlannedSeconds = 0
let snoozeTargetEndAtMs: number | null = null
let exerciseLastTickMs = 0
let titleAlertActive = false

function enqueueSessionSync(sessionId: string, task: () => Promise<void>): Promise<void> {
  const prev = sessionSyncQueues.get(sessionId) ?? Promise.resolve()
  const next = prev.then(task, task)
  sessionSyncQueues.set(sessionId, next)
  void next.finally(() => {
    if (sessionSyncQueues.get(sessionId) === next) {
      sessionSyncQueues.delete(sessionId)
    }
  })
  return next
}

function activeUserIdFor(targetMode: AppMode): string {
  if (authUser.value) return authUser.value.id
  return guestUserIdFor(targetMode)
}

function currentActiveUserId(): string {
  return activeUserIdFor(mode.value)
}

function clearTick() {
  if (tickId !== null) {
    window.clearInterval(tickId)
    tickId = null
  }
}

function resetInFlightTimerState() {
  clearTick()
  runTargetEndAtMs = null
  runPlannedSeconds = 0
  snoozeTargetEndAtMs = null
  exerciseLastTickMs = 0
  phase.value = 'idle'
  currentSession.value = null
  activeReminder.value = null
  reminderPopupVisible.value = false
  activeExerciseSession.value = null
  snoozeRemainingSeconds.value = 0
  restorePageTitle()
}

function isDisabledAccountError(err: unknown): boolean {
  return err instanceof ApiClientError && err.status === 403 && err.code === 'ACCOUNT_DISABLED'
}

function reportBackendFailure(err: unknown): string {
  // Single-flight disabled handler already shows the single toast and transitions cleanly.
  if (isDisabledAccountError(err)) {
    return DISABLED_ACCOUNT_TOAST
  }
  const { showToast } = useToast()
  const message =
    err instanceof ApiClientError && err.message ? err.message : SERVICE_UNAVAILABLE_MESSAGE
  showToast(message, 'error', 4800)
  return message
}

function requireBackendOnline(): boolean {
  if (!backendAvailable.value) return true
  if (!backendOnline.value) {
    backendErrorMessage.value = BACKEND_OFFLINE_BANNER_MESSAGE
    const { showToast } = useToast()
    showToast(SERVICE_UNAVAILABLE_MESSAGE, 'error', 4800)
    return false
  }
  return true
}

async function handleDisabledAccountOnce(): Promise<void> {
  if (handlingDisabledAccount) return
  handlingDisabledAccount = true
  try {
    clearPersistedTimerState(mode.value, currentActiveUserId())
    resetInFlightTimerState()
    authUser.value = null
    hydrateSeq++ // invalidate any in-flight hydrations from the disabled account
    try {
      await logoutAccountApi()
    } catch {
      // ignore network/logout errors; backend also deletes cookie on 403
    }
    const { showToast } = useToast()
    showToast(DISABLED_ACCOUNT_TOAST, 'error', 5000)
    if (backendOnline.value) {
      await hydrateFromBackend()
    }
  } finally {
    handlingDisabledAccount = false
  }
}

function loadExerciseOverlay() {
  const raw = readRaw(LOCAL_EXERCISE_PREVIEW_KEY)
  if (raw === null) {
    exerciseOverlay.value = { custom: [], overrides: {}, hiddenIds: [] }
    return
  }
  exerciseOverlay.value = readJsonStrict<LocalExercisePreviewOverlay>(LOCAL_EXERCISE_PREVIEW_KEY, {
    custom: [],
    overrides: {},
    hiddenIds: [],
  })
}

function persistExerciseOverlay() {
  writeJson(LOCAL_EXERCISE_PREVIEW_KEY, exerciseOverlay.value)
}

// ---------------------------------------------------------------------------
// Static Local Mode (V1 localStorage fallback ONLY when runtimeEntry === 'static')
// ---------------------------------------------------------------------------

function ensureLocalModeStorageInitialized(targetMode: AppMode) {
  const settingsKey = keyFor(targetMode, 'settings')
  if (readRaw(settingsKey) === null) {
    writeJson(settingsKey, defaultSettingsFor(targetMode))
  }

  const sessionsKey = keyFor(targetMode, 'sessions')
  if (readRaw(sessionsKey) === null) {
    writeJson(sessionsKey, targetMode === 'demo' ? clone(INITIAL_DEMO_SESSIONS) : [])
  }

  const remindersKey = keyFor(targetMode, 'reminders')
  if (readRaw(remindersKey) === null) {
    writeJson(remindersKey, targetMode === 'demo' ? clone(INITIAL_DEMO_REMINDERS) : [])
  }

  const activitiesKey = keyFor(targetMode, 'activities')
  if (readRaw(activitiesKey) === null) {
    writeJson(activitiesKey, targetMode === 'demo' ? clone(INITIAL_DEMO_RECORDS) : [])
  }

  const feedbacksKey = keyFor(targetMode, 'feedbacks')
  if (readRaw(feedbacksKey) === null) {
    writeJson(feedbacksKey, [])
  }
}

function loadLocalModeData(targetMode: AppMode) {
  if (backendAvailable.value) return
  ensureLocalModeStorageInitialized(targetMode)

  settings.value = {
    ...defaultSettingsFor(targetMode),
    ...readJsonStrict<Partial<UserSetting>>(keyFor(targetMode, 'settings'), {}),
    userId: guestUserIdFor(targetMode),
  }
  sessions.value = readJsonStrict<StudySession[]>(keyFor(targetMode, 'sessions'), [])
  reminders.value = readJsonStrict<ReminderLog[]>(keyFor(targetMode, 'reminders'), [])
  activities.value = readJsonStrict<ActivityRecord[]>(keyFor(targetMode, 'activities'), [])
  feedbacks.value = readJsonStrict<UserFeedback[]>(keyFor(targetMode, 'feedbacks'), [])
  serverDailyStats7d.value = null

  rebuildIdempotencySets()
  syncIdleClock()
}

function rebuildIdempotencySets(): Promise<void> {
  committedReminderKeys.clear()
  committedActivityActionKeys.clear()
  for (const r of reminders.value) {
    committedReminderKeys.add(`${r.sessionId}:${r.roundNo}:${r.attemptNo}`)
  }
  for (const a of activities.value) {
    if (a.reminderId) committedActivityActionKeys.add(`rem:${a.reminderId}`)
  }
  return restorePreferences()
}

function persistLocalSettings() {
  if (backendAvailable.value) return
  writeJson(keyFor(mode.value, 'settings'), settings.value)
}

function persistLocalSessions() {
  if (backendAvailable.value) return
  writeJson(keyFor(mode.value, 'sessions'), sessions.value)
}

function persistLocalReminders() {
  if (backendAvailable.value) return
  writeJson(keyFor(mode.value, 'reminders'), reminders.value)
}

function persistLocalActivities() {
  if (backendAvailable.value) return
  writeJson(keyFor(mode.value, 'activities'), activities.value)
}

function persistLocalFeedbacks() {
  if (backendAvailable.value) return
  writeJson(keyFor(mode.value, 'feedbacks'), feedbacks.value)
}

// ---------------------------------------------------------------------------
// Backend Persistence Hydration & Sync
// ---------------------------------------------------------------------------

async function refreshServerStats(): Promise<void> {
  if (!backendAvailable.value || !backendOnline.value) return
  const uid = currentActiveUserId()
  const src = mode.value
  try {
    const stats = await getDailyStatsApi(uid, src)
    if (uid === currentActiveUserId() && src === mode.value) {
      serverDailyStats7d.value = stats
    }
  } catch {
    // Connectivity / disabled hooks already handle status transitions
  }
}

async function refreshExercisesFromBackend(): Promise<void> {
  if (!backendAvailable.value || !backendOnline.value) return
  try {
    serverExercises.value = await listExercises()
  } catch {
    // Handled by connectivity hook
  }
}

async function hydrateFromBackend(targetModeOverride?: AppMode): Promise<boolean> {
  if (!backendAvailable.value || !backendOnline.value) return false
  const mySeq = ++hydrateSeq
  const targetMode = targetModeOverride ?? mode.value
  const targetUid = activeUserIdFor(targetMode)
  isHydrating.value = true

  try {
    const [settingRes, exRes, sessRes, remRes, actRes, fbRes, statsRes, demoStateRes] =
      await Promise.all([
        getUserSetting(targetUid),
        listExercises(),
        listSessions(targetUid, targetMode),
        listReminders(targetUid, targetMode),
        listActivities(targetUid, targetMode),
        listFeedbacksApi(targetUid, targetMode),
        getDailyStatsApi(targetUid, targetMode),
        targetMode === 'demo' ? getDemoStateApi(targetUid) : Promise.resolve(null),
      ])

    if (mySeq !== hydrateSeq) return false

    // Server-backed Demo initialization rule:
    // ONLY auto-reseed when SQLite demo_data_state === 'uninitialized' AND 0 demo records exist.
    // Once cleared ('cleared') or seeded ('seeded'), NEVER auto-POST data/reset across restarts or new browsers!
    if (
      targetMode === 'demo' &&
      demoStateRes?.demoDataState === 'uninitialized' &&
      sessRes.length === 0 &&
      remRes.length === 0 &&
      actRes.length === 0
    ) {
      await resetUserDataApi(targetUid, 'demo', 'reseed')
      forgetDelay('demo')
      clearPersistedTimerState('demo', targetUid)
      clearReminderClaims('demo', targetUid)
      const [s2, sess2, rem2, act2, fb2, stats2] = await Promise.all([
        getUserSetting(targetUid),
        listSessions(targetUid, 'demo'),
        listReminders(targetUid, 'demo'),
        listActivities(targetUid, 'demo'),
        listFeedbacksApi(targetUid, 'demo'),
        getDailyStatsApi(targetUid, 'demo'),
      ])
      if (mySeq !== hydrateSeq) return false
      mode.value = targetMode
      writeRaw(ACTIVE_MODE_KEY, targetMode)
      settings.value = s2
      serverExercises.value = exRes
      sessions.value = sess2
      reminders.value = rem2
      activities.value = act2
      feedbacks.value = fb2
      serverDailyStats7d.value = stats2
      await rebuildIdempotencySets()
      syncIdleClock()
      return true
    }

    mode.value = targetMode
    writeRaw(ACTIVE_MODE_KEY, targetMode)
    settings.value = settingRes
    serverExercises.value = exRes
    sessions.value = sessRes
    reminders.value = remRes
    activities.value = actRes
    feedbacks.value = fbRes
    serverDailyStats7d.value = statsRes
    await rebuildIdempotencySets()
    syncIdleClock()
    return true
  } catch (err) {
    if (mySeq === hydrateSeq) {
      reportBackendFailure(err)
    }
    return false
  } finally {
    if (mySeq === hydrateSeq) {
      isHydrating.value = false
    }
  }
}

async function bootStoreOnce(): Promise<void> {
  if (bootPromise) return bootPromise
  bootPromise = (async () => {
    loadExerciseOverlay()

    if (runtimeEntry.value === 'static') {
      // Static standalone entry (e.g. GitHub Pages / vite preview): zero /api/v1 requests
      backendChecked.value = true
      backendOnline.value = false
      loadLocalModeData(mode.value)
      return
    }

    // Explicit Backend Persistence Mode: permanently locked to backend; NEVER falls back to static!
    setConnectivityHandler((connected, msg) => {
      backendOnline.value = connected
      backendErrorMessage.value = connected ? '' : (msg ?? BACKEND_OFFLINE_BANNER_MESSAGE)
    })

    setAccountDisabledHandler(() => {
      void handleDisabledAccountOnce()
    })

    const healthy = await checkBackendHealth(1500)
    backendChecked.value = true

    if (!healthy) {
      backendOnline.value = false
      backendErrorMessage.value = BACKEND_OFFLINE_BANNER_MESSAGE
      return
    }

    backendOnline.value = true
    backendErrorMessage.value = ''

    try {
      const me = await getAuthMe({ suppressDisabledHook: true })
      authUser.value = me.authenticated && me.user ? me.user : null
    } catch (err) {
      authUser.value = null
      if (isDisabledAccountError(err)) {
        try {
          await logoutAccountApi()
        } catch {
          // ignore
        }
        const { showToast } = useToast()
        showToast(DISABLED_ACCOUNT_TOAST, 'error', 5000)
      }
    }

    if (backendOnline.value) {
      await hydrateFromBackend()
    }
  })()
  return bootPromise
}

function plannedSecondsForCurrentMode(): number {
  return mode.value === 'demo'
    ? settings.value.demoFocusSeconds
    : settings.value.normalFocusMinutes * 60
}

function snoozeSecondsForCurrentMode(): number {
  return mode.value === 'demo'
    ? settings.value.demoSnoozeSeconds
    : settings.value.normalSnoozeMinutes * 60
}

function syncIdleClock() {
  if (phase.value === 'idle') {
    focusRemainingSeconds.value = plannedSecondsForCurrentMode()
  }
}

const exercises = computed<ExerciseItem[]>(() => {
  const baseList =
    backendAvailable.value && serverExercises.value.length > 0
      ? serverExercises.value
      : DEFAULT_EXERCISES

  if (backendAvailable.value && isAdmin.value) {
    return baseList
  }

  const hidden = new Set(exerciseOverlay.value.hiddenIds)
  const visibleBase = baseList
    .filter((ex) => !hidden.has(ex.id))
    .map((ex) => exerciseOverlay.value.overrides[ex.id] ?? ex)
  return [...exerciseOverlay.value.custom, ...visibleBase]
})

function findExerciseById(id: string): ExerciseItem | undefined {
  return (
    exercises.value.find((e) => e.id === id) ??
    serverExercises.value.find((e) => e.id === id) ??
    DEFAULT_EXERCISES.find((e) => e.id === id)
  )
}

function pickRecommendedExercise(): ExerciseItem {
  const list = exercises.value.length > 0 ? exercises.value : DEFAULT_EXERCISES
  const idx = activities.value.length % list.length
  return list[idx] ?? DEFAULT_EXERCISES[0]
}

const notificationEnabled = ref(false)
const permission = ref<NotificationPermission | 'unsupported'>('unsupported')

function preferenceKey(kind: string, target = mode.value) {
  return ['studywell', runtimeEntry.value, target, activeUserIdFor(target), kind].join(':')
}

function timerStateKey(
  targetMode: AppMode = mode.value,
  targetUserId: string = activeUserIdFor(targetMode)
): string {
  return `studywell_timer_state_v1:${targetMode}:${targetUserId}`
}

function reminderClaimsKey(
  targetMode: AppMode = mode.value,
  targetUserId: string = activeUserIdFor(targetMode)
): string {
  return `studywell_reminder_claims_v1:${targetMode}:${targetUserId}`
}

function readPersistedTimerState(
  targetMode: AppMode = mode.value,
  targetUserId: string = activeUserIdFor(targetMode)
): PersistedTimerState | null {
  const data = readJsonStrict<PersistedTimerState | null>(
    timerStateKey(targetMode, targetUserId),
    null
  )
  if (
    !data ||
    data.version !== 1 ||
    data.mode !== targetMode ||
    data.userId !== targetUserId ||
    !data.sessionId ||
    !data.session
  ) {
    return null
  }
  return data
}

function writePersistedTimerState(state: PersistedTimerState): boolean {
  const key = timerStateKey(state.mode, state.userId)
  const serialized = JSON.stringify(state)
  writeRaw(key, serialized)
  return readRaw(key) === serialized
}

function clearPersistedTimerState(
  targetMode: AppMode = mode.value,
  targetUserId: string = activeUserIdFor(targetMode)
): void {
  removeRaw(timerStateKey(targetMode, targetUserId))
}

function readReminderClaims(
  targetMode: AppMode = mode.value,
  targetUserId: string = activeUserIdFor(targetMode)
): Record<string, ReminderClaimRecord> {
  return readJsonStrict<Record<string, ReminderClaimRecord>>(
    reminderClaimsKey(targetMode, targetUserId),
    {}
  )
}

function hasReminderClaim(
  claimKey: string,
  targetMode: AppMode = mode.value,
  targetUserId: string = activeUserIdFor(targetMode)
): boolean {
  const claims = readReminderClaims(targetMode, targetUserId)
  return Boolean(claims[claimKey])
}

function writeReminderClaim(
  claimKey: string,
  record: ReminderClaimRecord,
  targetMode: AppMode = mode.value,
  targetUserId: string = activeUserIdFor(targetMode)
): void {
  const claims = readReminderClaims(targetMode, targetUserId)
  claims[claimKey] = record
  const entries = Object.entries(claims)
  if (entries.length > 80) {
    entries.sort((a, b) => b[1].claimedAt - a[1].claimedAt)
    const trimmed = Object.fromEntries(entries.slice(0, 60))
    writeJson(reminderClaimsKey(targetMode, targetUserId), trimmed)
  } else {
    writeJson(reminderClaimsKey(targetMode, targetUserId), claims)
  }
}

function clearReminderClaims(
  targetMode: AppMode = mode.value,
  targetUserId: string = activeUserIdFor(targetMode)
): void {
  removeRaw(reminderClaimsKey(targetMode, targetUserId))
}

function withCrossTabLock<T>(lockName: string, fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
    return navigator.locks.request(lockName, () => fn()).catch(() => fn())
  }
  const run = localLockQueue.then(() => fn())
  localLockQueue = run.then(
    () => {},
    () => {}
  )
  return run
}

function isPageBlurredOrHidden(): boolean {
  if (typeof document === 'undefined') return false
  return document.visibilityState === 'hidden' || !document.hasFocus()
}

function setAlertPageTitle(): void {
  if (typeof document === 'undefined') return
  titleAlertActive = true
  document.title = ALERT_PAGE_TITLE
}

function restorePageTitle(): void {
  if (typeof document === 'undefined') return
  if (titleAlertActive || document.title === ALERT_PAGE_TITLE) {
    titleAlertActive = false
    document.title = ORIGINAL_PAGE_TITLE
  }
}

function checkPermission() {
  permission.value =
    typeof window !== 'undefined' && window.isSecureContext && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
}

async function toggleNotifications() {
  const key = preferenceKey('notification')
  checkPermission()
  const enable = !notificationEnabled.value || permission.value !== 'granted'
  if (enable && permission.value === 'default') {
    try {
      permission.value = await Notification.requestPermission()
    } catch {
      permission.value = 'unsupported'
    }
  }
  if (key !== preferenceKey('notification')) return
  notificationEnabled.value = enable && permission.value === 'granted'
  writeRaw(key, String(notificationEnabled.value))
}

function forgetDelay(target = mode.value) {
  removeRaw(preferenceKey('delay', target))
}

function cancelSnooze() {
  if (phase.value !== 'snoozed') return
  forgetDelay()
  clearPersistedTimerState(mode.value, currentActiveUserId())
  resetInFlightTimerState()
  syncIdleClock()
}

function fireReminderSideEffectsOnce(remState: ActiveReminderState) {
  if (settings.value.soundEnabled) {
    playReminderChime()
  }
  const unfocusedOrHidden = isPageBlurredOrHidden()
  if (unfocusedOrHidden) {
    setAlertPageTitle()
  }
  checkPermission()
  if (notificationEnabled.value && permission.value === 'granted' && unfocusedOrHidden) {
    try {
      const notice = new Notification('学憩 · 该休息啦', {
        body: remState.reasonText,
        silent: true,
        tag: `studywell-reminder-${remState.sessionId}-${remState.roundNo}-${remState.attemptNo}`,
      })
      notice.onclick = () => {
        window.focus()
        restorePageTitle()
        notice.close()
      }
    } catch {
      useToast().showToast('浏览器无法显示系统通知，请检查站点权限或使用页面弹窗', 'warning')
    }
  }
}

function buildReminderState(
  sessionId: string,
  roundNo: number,
  attemptNo: number,
  triggeredAt: string,
  recommendedExerciseId?: string
): ActiveReminderState {
  const chosen =
    (recommendedExerciseId ? findExerciseById(recommendedExerciseId) : undefined) ??
    pickRecommendedExercise()
  return {
    sessionId,
    roundNo,
    attemptNo,
    triggeredAt,
    recommendedExerciseId: chosen.id,
    reasonText:
      attemptNo > 1
        ? `延后提醒已到点（本轮第 ${attemptNo} 次柔和提醒），起身活动保护视力与肩颈吧`
        : '本轮专注已达成，给自己一小段微运动放松一下吧',
  }
}

function isReminderAlreadyResponded(
  sessionId: string,
  roundNo: number,
  attemptNo: number
): boolean {
  const key = `${sessionId}:${roundNo}:${attemptNo}`
  if (committedReminderKeys.has(key)) return true
  return reminders.value.some(
    (r) => r.sessionId === sessionId && r.roundNo === roundNo && r.attemptNo === attemptNo
  )
}

function claimReminderLeadership(
  claimKey: string,
  triggeredAt: string,
  targetMode: AppMode = mode.value,
  targetUserId: string = activeUserIdFor(targetMode)
): boolean {
  if (hasReminderClaim(claimKey, targetMode, targetUserId)) {
    return false
  }
  writeReminderClaim(
    claimKey,
    { claimedAt: Date.now(), triggeredAt, ownerTabId: TAB_ID },
    targetMode,
    targetUserId
  )
  const verified = readReminderClaims(targetMode, targetUserId)[claimKey]
  return Boolean(verified && verified.ownerTabId === TAB_ID)
}

function persistRemindingState(
  scopeMode: AppMode,
  scopeUserId: string,
  session: StudySession,
  remState: ActiveReminderState,
  options?: { ownerTabId?: string | null; popupShownOnce?: boolean }
) {
  writePersistedTimerState({
    version: 1,
    mode: scopeMode,
    userId: scopeUserId,
    phase: 'reminding',
    sessionId: session.id,
    session,
    plannedSeconds: session.plannedFocusSeconds,
    elapsedBeforeRunSeconds: session.elapsedFocusSeconds,
    startedRunAtMs: null,
    targetEndAtMs: null,
    remainingSecondsWhenPaused: null,
    activeReminder: remState,
    ownerTabId: options?.ownerTabId ?? TAB_ID,
    popupShownOnce: options?.popupShownOnce ?? true,
    updatedAtMs: Date.now(),
  })
}

function replayPausedSessionSyncInBackground(saved: PersistedTimerState, elapsed: number) {
  if (!backendAvailable.value || !backendOnline.value) return
  const sessionId = saved.sessionId
  const scopeMode = saved.mode
  const scopeUserId = saved.userId
  void enqueueSessionSync(sessionId, async () => {
    if (!backendOnline.value) return
    const existing = sessions.value.find((s) => s.id === sessionId)
    let synced: StudySession | null = null
    try {
      if (!existing && saved.needsBackendCreateSync) {
        const created = await createSessionApi(
          {
            id: sessionId,
            userId: scopeUserId,
            source: scopeMode,
            status: 'paused',
            plannedFocusSeconds: saved.plannedSeconds,
            elapsedFocusSeconds: elapsed,
            startedAt: saved.session.startedAt ?? saved.session.createdAt,
            endedAt: null,
          },
          { keepalive: true }
        )
        if (created.status === 'running') {
          synced = await patchSessionApi(
            sessionId,
            { status: 'paused', elapsedFocusSeconds: elapsed },
            { keepalive: true }
          )
        } else {
          synced = created
        }
      } else if (!existing || existing.status === 'running') {
        synced = await patchSessionApi(
          sessionId,
          { status: 'paused', elapsedFocusSeconds: elapsed },
          { keepalive: true }
        )
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404 && saved.needsBackendCreateSync) {
        try {
          synced = await createSessionApi(
            {
              id: sessionId,
              userId: scopeUserId,
              source: scopeMode,
              status: 'paused',
              plannedFocusSeconds: saved.plannedSeconds,
              elapsedFocusSeconds: elapsed,
              startedAt: saved.session.startedAt ?? saved.session.createdAt,
              endedAt: null,
            },
            { keepalive: true }
          )
        } catch {
          // ignore if offline or unloading
        }
      }
      return
    }

    if (synced && mode.value === scopeMode && currentActiveUserId() === scopeUserId) {
      upsertSessionLocal(synced)
      const latestSaved = readPersistedTimerState(scopeMode, scopeUserId)
      if (latestSaved && latestSaved.sessionId === sessionId && latestSaved.phase === 'paused') {
        writePersistedTimerState({
          ...latestSaved,
          session: synced,
          needsBackendPauseSync: false,
          needsBackendCreateSync: false,
          updatedAtMs: Date.now(),
        })
      }
      if (phase.value === 'paused' && currentSession.value?.id === sessionId) {
        currentSession.value = synced
      }
    }
  })
}

function applySilentPersistedState(saved: PersistedTimerState | null): Promise<void> {
  if (!saved) {
    if (phase.value !== 'exercising') {
      resetInFlightTimerState()
      syncIdleClock()
    }
    return Promise.resolve()
  }

  if (saved.phase === 'running' && saved.targetEndAtMs !== null) {
    const remaining = Math.max(0, Math.ceil((saved.targetEndAtMs - Date.now()) / 1000))
    const elapsed = Math.min(saved.plannedSeconds, Math.max(0, saved.plannedSeconds - remaining))
    runTargetEndAtMs = saved.targetEndAtMs
    runPlannedSeconds = saved.plannedSeconds
    snoozeTargetEndAtMs = null
    currentSession.value = {
      ...saved.session,
      status: 'running',
      elapsedFocusSeconds: elapsed,
    }
    activeReminder.value = null
    reminderPopupVisible.value = false
    focusRemainingSeconds.value = remaining
    if (remaining <= 0) {
      clearTick()
      return completeFocusSessionIdempotently(
        currentSession.value,
        saved.plannedSeconds,
        saved.mode,
        saved.userId,
        saved.needsBackendCreateSync
      )
    }
    phase.value = 'running'
    startTickLoop()
    return Promise.resolve()
  }

  if (saved.phase === 'paused') {
    clearTick()
    runTargetEndAtMs = null
    snoozeTargetEndAtMs = null
    runPlannedSeconds = saved.plannedSeconds
    const remaining = Math.max(
      1,
      saved.remainingSecondsWhenPaused ??
        Math.max(1, saved.plannedSeconds - saved.elapsedBeforeRunSeconds)
    )
    const elapsed = Math.min(saved.plannedSeconds, Math.max(0, saved.plannedSeconds - remaining))
    currentSession.value = {
      ...saved.session,
      status: 'paused',
      elapsedFocusSeconds: elapsed,
    }
    activeReminder.value = null
    reminderPopupVisible.value = false
    focusRemainingSeconds.value = remaining
    phase.value = 'paused'

    const existing = sessions.value.find((s) => s.id === saved.sessionId)
    if (
      backendAvailable.value &&
      (saved.needsBackendPauseSync || saved.needsBackendCreateSync || existing?.status === 'running')
    ) {
      replayPausedSessionSyncInBackground(saved, elapsed)
    }
    return Promise.resolve()
  }

  if (saved.phase === 'snoozed' && saved.activeReminder && saved.targetEndAtMs !== null) {
    if (
      isReminderAlreadyResponded(
        saved.activeReminder.sessionId,
        saved.activeReminder.roundNo,
        saved.activeReminder.attemptNo + 1
      )
    ) {
      clearPersistedTimerState(saved.mode, saved.userId)
      resetInFlightTimerState()
      syncIdleClock()
      return Promise.resolve()
    }
    runTargetEndAtMs = null
    snoozeTargetEndAtMs = saved.targetEndAtMs
    currentSession.value = saved.session
    activeReminder.value = saved.activeReminder
    reminderPopupVisible.value = false
    const remaining = Math.max(0, Math.ceil((saved.targetEndAtMs - Date.now()) / 1000))
    snoozeRemainingSeconds.value = remaining
    phase.value = 'snoozed'
    if (remaining <= 0) {
      clearTick()
      return handleSnoozeExpiryIdempotently(
        saved.activeReminder,
        saved.session,
        saved.mode,
        saved.userId
      )
    }
    startTickLoop()
    return Promise.resolve()
  }

  if (saved.phase === 'reminding' && saved.activeReminder) {
    if (
      isReminderAlreadyResponded(
        saved.activeReminder.sessionId,
        saved.activeReminder.roundNo,
        saved.activeReminder.attemptNo
      ) ||
      !settings.value.reminderEnabled
    ) {
      clearPersistedTimerState(saved.mode, saved.userId)
      resetInFlightTimerState()
      syncIdleClock()
      return Promise.resolve()
    }
    clearTick()
    runTargetEndAtMs = null
    snoozeTargetEndAtMs = null
    currentSession.value = saved.session
    activeReminder.value = saved.activeReminder
    // On F5 reload, 2nd reopen, or non-owner tab sync, suppress floating popup (0 card, 0 sound/notif)
    // and preserve inline pending-reminder entry so user can open it explicitly.
    reminderPopupVisible.value = false
    focusRemainingSeconds.value = 0
    phase.value = 'reminding'
    return Promise.resolve()
  }

  clearPersistedTimerState(saved.mode, saved.userId)
  resetInFlightTimerState()
  syncIdleClock()
  return Promise.resolve()
}

function parkedFocusKey(targetMode: AppMode, userId: string): string {
  return `${prefixFor(targetMode)}pausedFocus:${userId}`
}

function forgetParked(targetMode: AppMode, userId?: string): void {
  const uid = userId ?? activeUserIdFor(targetMode)
  removeRaw(parkedFocusKey(targetMode, uid))
}

function readParkedFocus(targetMode: AppMode, userId: string): StudySession | null {
  const saved = readJsonStrict<StudySession | null>(parkedFocusKey(targetMode, userId), null)
  if (
    !saved ||
    saved.source !== targetMode ||
    saved.status !== 'paused' ||
    !Number.isInteger(saved.plannedFocusSeconds) ||
    !Number.isInteger(saved.elapsedFocusSeconds) ||
    saved.elapsedFocusSeconds < 0 ||
    saved.elapsedFocusSeconds >= saved.plannedFocusSeconds
  ) {
    return null
  }
  return saved
}

function restorePreferences(): Promise<void> {
  checkPermission()
  notificationEnabled.value =
    readRaw(preferenceKey('notification')) === 'true' && permission.value === 'granted'
  if (phase.value !== 'idle') return Promise.resolve()

  const scopeMode = mode.value
  const scopeUserId = currentActiveUserId()
  const saved = readPersistedTimerState(scopeMode, scopeUserId)
  const parked = readParkedFocus(scopeMode, scopeUserId)

  if (!saved) {
    if (!parked) return Promise.resolve()
    const existingParked = sessions.value.find((s) => s.id === parked.id)
    if (
      (backendAvailable.value && !existingParked) ||
      existingParked?.status === 'completed' ||
      existingParked?.status === 'ended'
    ) {
      forgetParked(scopeMode, scopeUserId)
      return Promise.resolve()
    }
    const restoredSession = existingParked
      ? {
          ...existingParked,
          status: 'paused' as const,
          elapsedFocusSeconds: parked.elapsedFocusSeconds,
        }
      : parked
    const remaining = Math.max(1, restoredSession.plannedFocusSeconds - restoredSession.elapsedFocusSeconds)
    runTargetEndAtMs = null
    runPlannedSeconds = restoredSession.plannedFocusSeconds
    currentSession.value = restoredSession
    focusRemainingSeconds.value = remaining
    activeReminder.value = null
    reminderPopupVisible.value = false
    phase.value = 'paused'
    return Promise.resolve()
  }

  // Validate against loaded sessions & reminders
  const existingSession = sessions.value.find((s) => s.id === saved.sessionId)
  if (backendAvailable.value && !existingSession && !saved.needsBackendCreateSync) {
    // Session was cleared or deleted on backend
    clearPersistedTimerState(scopeMode, scopeUserId)
    if (parked?.id === saved.sessionId) forgetParked(scopeMode, scopeUserId)
    return Promise.resolve()
  }
  if (existingSession?.status === 'ended' || existingSession?.status === 'completed') {
    if (parked?.id === saved.sessionId) forgetParked(scopeMode, scopeUserId)
  }
  if (existingSession?.status === 'ended') {
    clearPersistedTimerState(scopeMode, scopeUserId)
    return Promise.resolve()
  }

  // Never let a stale backend 'running' status overwrite a locally paused snapshot!
  if (saved.phase === 'paused') {
    return applySilentPersistedState({
      ...saved,
      session: existingSession
        ? {
            ...existingSession,
            status: 'paused',
            elapsedFocusSeconds: saved.elapsedBeforeRunSeconds,
          }
        : saved.session,
    })
  }

  if (saved.phase === 'running' && existingSession?.status === 'completed') {
    // Session already completed (e.g. another tab); check whether reminder is still pending
    if (isReminderAlreadyResponded(saved.sessionId, 1, 1) || !settings.value.reminderEnabled) {
      clearPersistedTimerState(scopeMode, scopeUserId)
      return Promise.resolve()
    }
    const claimKey = `${saved.sessionId}:1:1`
    const existingClaim = readReminderClaims(scopeMode, scopeUserId)[claimKey]
    const remState = buildReminderState(
      saved.sessionId,
      1,
      1,
      existingClaim?.triggeredAt ?? existingSession.endedAt ?? new Date().toISOString()
    )
    persistRemindingState(scopeMode, scopeUserId, existingSession, remState, {
      ownerTabId: existingClaim?.ownerTabId ?? null,
      popupShownOnce: true,
    })
    currentSession.value = existingSession
    activeReminder.value = remState
    reminderPopupVisible.value = false
    focusRemainingSeconds.value = 0
    phase.value = 'reminding'
    return Promise.resolve()
  }

  if (saved.phase === 'snoozed' && saved.activeReminder) {
    const rem = saved.activeReminder
    const hasSnoozeLog = reminders.value.some(
      (r) =>
        r.sessionId === rem.sessionId &&
        r.roundNo === rem.roundNo &&
        r.attemptNo === rem.attemptNo &&
        r.action === 'snooze'
    )
    if (!hasSnoozeLog || (existingSession === undefined && !sessions.value.some((s) => s.id === rem.sessionId))) {
      clearPersistedTimerState(scopeMode, scopeUserId)
      return Promise.resolve()
    }
  }

  return applySilentPersistedState({
    ...saved,
    session: existingSession ?? saved.session,
  })
}

function upsertSessionLocal(session: StudySession) {
  const exists = sessions.value.some((s) => s.id === session.id)
  if (exists) {
    sessions.value = sessions.value.map((s) => (s.id === session.id ? { ...session } : s))
  } else {
    sessions.value = [{ ...session }, ...sessions.value]
  }
  persistLocalSessions()
}

async function completeFocusSessionIdempotently(
  targetSession: StudySession,
  plannedSeconds: number,
  scopeMode: AppMode,
  scopeUserId: string,
  needsBackendCreateSync = false
): Promise<void> {
  const claimKey = `${targetSession.id}:1:1`
  const inflightId = `${scopeMode}:${scopeUserId}:${claimKey}`
  if (inFlightClaimKeys.has(inflightId)) return
  inFlightClaimKeys.add(inflightId)

  try {
    // Wait for any in-flight POST/PATCH on this session in this tab before completing
    const pendingSync = sessionSyncQueues.get(targetSession.id)
    if (pendingSync) {
      await pendingSync.catch(() => {})
    }

    await withCrossTabLock(`studywell_claim:${inflightId}`, async () => {
      if (mode.value !== scopeMode || currentActiveUserId() !== scopeUserId) return

      if (isReminderAlreadyResponded(targetSession.id, 1, 1)) {
        clearPersistedTimerState(scopeMode, scopeUserId)
        resetInFlightTimerState()
        syncIdleClock()
        return
      }

      if (hasReminderClaim(claimKey, scopeMode, scopeUserId)) {
        // Already claimed by another tab or earlier boot; sync silently with NO floating popup & NO side effects
        if (!backendAvailable.value) {
          sessions.value = readJsonStrict<StudySession[]>(keyFor(scopeMode, 'sessions'), sessions.value)
        } else if (backendOnline.value) {
          try {
            sessions.value = await listSessions(scopeUserId, scopeMode)
          } catch {
            // ignore transient sync error
          }
        }
        await applySilentPersistedState(readPersistedTimerState(scopeMode, scopeUserId))
        return
      }

      const nowIso = new Date().toISOString()
      // Atomically claim leadership BEFORE side effects / floating card display
      if (!claimReminderLeadership(claimKey, nowIso, scopeMode, scopeUserId)) {
        await applySilentPersistedState(readPersistedTimerState(scopeMode, scopeUserId))
        return
      }

      let finished: StudySession = {
        ...targetSession,
        status: 'completed',
        plannedFocusSeconds: plannedSeconds,
        elapsedFocusSeconds: plannedSeconds,
        endedAt: nowIso,
        updatedAt: nowIso,
      }

      if (backendAvailable.value) {
        if (!requireBackendOnline()) {
          resetInFlightTimerState()
          syncIdleClock()
          return
        }
        const alreadyCompleted = sessions.value.find(
          (s) => s.id === targetSession.id && s.status === 'completed'
        )
        if (alreadyCompleted) {
          finished = alreadyCompleted
        } else {
          const existsInList = sessions.value.some((s) => s.id === targetSession.id)
          try {
            if (!existsInList && needsBackendCreateSync) {
              const created = await createSessionApi({
                id: targetSession.id,
                userId: scopeUserId,
                source: scopeMode,
                status: 'completed',
                plannedFocusSeconds: plannedSeconds,
                elapsedFocusSeconds: plannedSeconds,
                startedAt: targetSession.startedAt ?? targetSession.createdAt,
                endedAt: nowIso,
              })
              finished =
                created.status === 'running'
                  ? await patchSessionApi(targetSession.id, {
                      status: 'completed',
                      elapsedFocusSeconds: plannedSeconds,
                      endedAt: nowIso,
                    })
                  : created
            } else {
              finished = await patchSessionApi(targetSession.id, {
                status: 'completed',
                elapsedFocusSeconds: plannedSeconds,
                endedAt: nowIso,
              })
            }
          } catch (err) {
            if (err instanceof ApiClientError && err.status === 404 && needsBackendCreateSync) {
              finished = await createSessionApi({
                id: targetSession.id,
                userId: scopeUserId,
                source: scopeMode,
                status: 'completed',
                plannedFocusSeconds: plannedSeconds,
                elapsedFocusSeconds: plannedSeconds,
                startedAt: targetSession.startedAt ?? targetSession.createdAt,
                endedAt: nowIso,
              })
            } else if (err instanceof ApiClientError && err.status === 409 && err.code === 'INVALID_TRANSITION') {
              try {
                const latest = await listSessions(scopeUserId, scopeMode)
                sessions.value = latest
                const matched = latest.find((s) => s.id === targetSession.id)
                if (matched) finished = matched
              } catch {
                // fallback to local finished snapshot
              }
            } else {
              reportBackendFailure(err)
              clearPersistedTimerState(scopeMode, scopeUserId)
              resetInFlightTimerState()
              syncIdleClock()
              return
            }
          }
        }
        if (mode.value !== scopeMode || currentActiveUserId() !== scopeUserId) return
        upsertSessionLocal(finished)
        void refreshServerStats()
      } else {
        const latestLocal = readJsonStrict<StudySession[]>(keyFor(scopeMode, 'sessions'), sessions.value)
        sessions.value = latestLocal
        const alreadyCompleted = latestLocal.find(
          (s) => s.id === targetSession.id && s.status === 'completed'
        )
        if (alreadyCompleted) {
          finished = alreadyCompleted
        } else {
          upsertSessionLocal(finished)
        }
      }

      forgetParked(scopeMode, scopeUserId)
      clearTick()
      runTargetEndAtMs = null
      snoozeTargetEndAtMs = null

      const remState = buildReminderState(finished.id, 1, 1, nowIso)
      if (settings.value.reminderEnabled) {
        currentSession.value = finished
        activeReminder.value = remState
        reminderPopupVisible.value = true
        focusRemainingSeconds.value = 0
        phase.value = 'reminding'
        persistRemindingState(scopeMode, scopeUserId, finished, remState, {
          ownerTabId: TAB_ID,
          popupShownOnce: true,
        })
      } else {
        clearPersistedTimerState(scopeMode, scopeUserId)
        resetInFlightTimerState()
        syncIdleClock()
      }

      fireReminderSideEffectsOnce(remState)
    })
  } finally {
    inFlightClaimKeys.delete(inflightId)
  }
}

async function handleSnoozeExpiryIdempotently(
  prevReminder: ActiveReminderState,
  sessionSnapshot: StudySession,
  scopeMode: AppMode,
  scopeUserId: string
): Promise<void> {
  const nextAttemptNo = prevReminder.attemptNo + 1
  const claimKey = `${prevReminder.sessionId}:${prevReminder.roundNo}:${nextAttemptNo}`
  const inflightId = `${scopeMode}:${scopeUserId}:${claimKey}`
  if (inFlightClaimKeys.has(inflightId)) return
  inFlightClaimKeys.add(inflightId)

  try {
    await withCrossTabLock(`studywell_claim:${inflightId}`, async () => {
      if (mode.value !== scopeMode || currentActiveUserId() !== scopeUserId) return

      if (isReminderAlreadyResponded(prevReminder.sessionId, prevReminder.roundNo, nextAttemptNo)) {
        clearPersistedTimerState(scopeMode, scopeUserId)
        resetInFlightTimerState()
        syncIdleClock()
        return
      }

      const nowIso = new Date().toISOString()
      if (!claimReminderLeadership(claimKey, nowIso, scopeMode, scopeUserId)) {
        await applySilentPersistedState(readPersistedTimerState(scopeMode, scopeUserId))
        return
      }

      clearTick()
      snoozeTargetEndAtMs = null
      snoozeRemainingSeconds.value = 0

      const nextRem = buildReminderState(
        prevReminder.sessionId,
        prevReminder.roundNo,
        nextAttemptNo,
        nowIso,
        prevReminder.recommendedExerciseId
      )

      if (settings.value.reminderEnabled) {
        currentSession.value = sessionSnapshot
        activeReminder.value = nextRem
        reminderPopupVisible.value = true
        phase.value = 'reminding'
        persistRemindingState(scopeMode, scopeUserId, sessionSnapshot, nextRem, {
          ownerTabId: TAB_ID,
          popupShownOnce: true,
        })
      } else {
        clearPersistedTimerState(scopeMode, scopeUserId)
        resetInFlightTimerState()
        syncIdleClock()
      }

      fireReminderSideEffectsOnce(nextRem)
    })
  } finally {
    inFlightClaimKeys.delete(inflightId)
  }
}

function syncFromWallClock() {
  if (isSwitchingMode.value) return
  if (phase.value === 'running' && currentSession.value && runTargetEndAtMs !== null) {
    const remaining = Math.max(0, Math.ceil((runTargetEndAtMs - Date.now()) / 1000))
    const planned = runPlannedSeconds || currentSession.value.plannedFocusSeconds
    const elapsed = Math.min(planned, Math.max(0, planned - remaining))
    if (remaining <= 0) {
      focusRemainingSeconds.value = 0
      currentSession.value = {
        ...currentSession.value,
        elapsedFocusSeconds: planned,
        updatedAt: new Date().toISOString(),
      }
      clearTick()
      const active = currentSession.value
      void completeFocusSessionIdempotently(active, planned, mode.value, currentActiveUserId())
      return
    }
    if (focusRemainingSeconds.value !== remaining) {
      focusRemainingSeconds.value = remaining
      currentSession.value = {
        ...currentSession.value,
        elapsedFocusSeconds: elapsed,
        updatedAt: new Date().toISOString(),
      }
    }
    return
  }

  if (phase.value === 'snoozed' && activeReminder.value && snoozeTargetEndAtMs !== null) {
    const remaining = Math.max(0, Math.ceil((snoozeTargetEndAtMs - Date.now()) / 1000))
    snoozeRemainingSeconds.value = remaining
    if (remaining <= 0) {
      clearTick()
      const prev = activeReminder.value
      const sessSnapshot =
        currentSession.value ??
        sessions.value.find((s) => s.id === prev.sessionId) ?? {
          id: prev.sessionId,
          userId: currentActiveUserId(),
          source: mode.value,
          status: 'completed',
          plannedFocusSeconds: plannedSecondsForCurrentMode(),
          elapsedFocusSeconds: plannedSecondsForCurrentMode(),
          startedAt: prev.triggeredAt,
          endedAt: prev.triggeredAt,
          createdAt: prev.triggeredAt,
          updatedAt: prev.triggeredAt,
        }
      void handleSnoozeExpiryIdempotently(prev, sessSnapshot, mode.value, currentActiveUserId())
    }
    return
  }

  if (phase.value === 'exercising' && activeExerciseSession.value) {
    if (!activeExerciseSession.value.paused && activeExerciseSession.value.remainingSeconds > 0) {
      const now = Date.now()
      if (exerciseLastTickMs <= 0) {
        exerciseLastTickMs = now
        return
      }
      const elapsedSec = Math.floor((now - exerciseLastTickMs) / 1000)
      if (elapsedSec >= 1) {
        exerciseLastTickMs += elapsedSec * 1000
        activeExerciseSession.value.remainingSeconds = Math.max(
          0,
          activeExerciseSession.value.remainingSeconds - elapsedSec
        )
      }
    }
  }
}

function startTickLoop() {
  clearTick()
  tickId = window.setInterval(() => {
    syncFromWallClock()
  }, 250)
}

async function recordReminderAction(
  remState: ActiveReminderState,
  action: ReminderAction
): Promise<{ created: boolean; ok: boolean; log?: ReminderLog }> {
  const uniqueKey = `${remState.sessionId}:${remState.roundNo}:${remState.attemptNo}`
  const existing = reminders.value.find(
    (r) =>
      r.sessionId === remState.sessionId &&
      r.roundNo === remState.roundNo &&
      r.attemptNo === remState.attemptNo
  )
  if (existing || committedReminderKeys.has(uniqueKey) || inFlightReminderKeys.has(uniqueKey)) {
    return { created: false, ok: true, log: existing }
  }

  if (backendAvailable.value && !requireBackendOnline()) {
    return { created: false, ok: false }
  }

  inFlightReminderKeys.add(uniqueKey)
  const nowIso = new Date().toISOString()
  const payload: ReminderLog = {
    id: makeId('rem'),
    userId: currentActiveUserId(),
    sessionId: remState.sessionId,
    source: mode.value,
    roundNo: remState.roundNo,
    attemptNo: remState.attemptNo,
    action,
    triggeredAt: remState.triggeredAt,
    respondedAt: nowIso,
    createdAt: nowIso,
  }

  try {
    if (backendAvailable.value) {
      const saved = await createReminderApi(payload)
      if (activeReminder.value !== remState) return { created: false, ok: false }
      committedReminderKeys.add(uniqueKey)
      if (!reminders.value.some((r) => r.id === saved.id)) {
        reminders.value = [saved, ...reminders.value]
      }
      void refreshServerStats()
      return { created: true, ok: true, log: saved }
    }

    committedReminderKeys.add(uniqueKey)
    reminders.value = [payload, ...reminders.value]
    persistLocalReminders()
    return { created: true, ok: true, log: payload }
  } catch (err) {
    reportBackendFailure(err)
    return { created: false, ok: false }
  } finally {
    inFlightReminderKeys.delete(uniqueKey)
  }
}

export function useStudyWellStore() {
  if (!initialized) {
    initialized = true
    window.addEventListener('pagehide', () => {
      isPageUnloading = true
    })
    window.addEventListener('beforeunload', () => {
      isPageUnloading = true
    })
    window.addEventListener('focus', () => {
      restorePageTitle()
      checkPermission()
      syncFromWallClock()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (document.hasFocus()) {
          restorePageTitle()
        }
        checkPermission()
        syncFromWallClock()
      }
    })
    window.addEventListener('storage', (e) => {
      if (isSwitchingMode.value) return
      const currentTimerKey = timerStateKey()
      if (e.key === currentTimerKey) {
        if (!backendAvailable.value) {
          sessions.value = readJsonStrict<StudySession[]>(keyFor(mode.value, 'sessions'), sessions.value)
          reminders.value = readJsonStrict<ReminderLog[]>(keyFor(mode.value, 'reminders'), reminders.value)
          activities.value = readJsonStrict<ActivityRecord[]>(keyFor(mode.value, 'activities'), activities.value)
          committedReminderKeys.clear()
          for (const r of reminders.value) {
            committedReminderKeys.add(`${r.sessionId}:${r.roundNo}:${r.attemptNo}`)
          }
        } else if (backendOnline.value) {
          const uid = currentActiveUserId()
          const src = mode.value
          void Promise.all([listSessions(uid, src), listReminders(uid, src)])
            .then(([sessList, remList]) => {
              if (uid === currentActiveUserId() && src === mode.value) {
                sessions.value = sessList
                reminders.value = remList
                committedReminderKeys.clear()
                for (const r of remList) {
                  committedReminderKeys.add(`${r.sessionId}:${r.roundNo}:${r.attemptNo}`)
                }
              }
            })
            .catch(() => {})
        }
        void applySilentPersistedState(readPersistedTimerState())
        return
      }
      if (!backendAvailable.value) {
        if (e.key === keyFor(mode.value, 'sessions')) {
          sessions.value = readJsonStrict<StudySession[]>(keyFor(mode.value, 'sessions'), sessions.value)
        } else if (e.key === keyFor(mode.value, 'reminders')) {
          reminders.value = readJsonStrict<ReminderLog[]>(keyFor(mode.value, 'reminders'), reminders.value)
          committedReminderKeys.clear()
          for (const r of reminders.value) {
            committedReminderKeys.add(`${r.sessionId}:${r.roundNo}:${r.attemptNo}`)
          }
        } else if (e.key === keyFor(mode.value, 'activities')) {
          activities.value = readJsonStrict<ActivityRecord[]>(keyFor(mode.value, 'activities'), activities.value)
        }
      }
    })
    void bootStoreOnce().finally(() => {
      booting.value = false
    })
  }

  const isDemoMode = computed(() => mode.value === 'demo')
  const activeUserId = computed(() => currentActiveUserId())

  const focusTotalSeconds = computed(() =>
    currentSession.value ? currentSession.value.plannedFocusSeconds : plannedSecondsForCurrentMode()
  )

  const focusProgressPercent = computed(() => {
    const total = focusTotalSeconds.value
    if (total <= 0) return 0
    const elapsed = total - focusRemainingSeconds.value
    return Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)))
  })

  const getExerciseCountdownSeconds = (exercise: ExerciseItem): number => {
    return mode.value === 'demo' ? exercise.demoDurationSeconds : exercise.durationSeconds
  }

  // Mode switching (strictly isolated namespaces, atomic UI commit with zero mismatched frames)
  const applyMode = async (nextMode: AppMode): Promise<void> => {
    if (isSwitchingMode.value || mode.value === nextMode) return

    const targetUid = activeUserIdFor(nextMode)
    const hadParked = readParkedFocus(nextMode, targetUid) !== null
    lastModeSwitchRestoredParked.value = false

    // Immediately stop old mode's tick callback without touching its persisted localStorage timer state
    resetInFlightTimerState()

    if (!backendAvailable.value) {
      mode.value = nextMode
      writeRaw(ACTIVE_MODE_KEY, nextMode)
      loadLocalModeData(nextMode)
      if (hadParked && phase.value === 'paused' && currentSession.value) {
        lastModeSwitchRestoredParked.value = true
      }
      return
    }

    if (!backendOnline.value) {
      requireBackendOnline()
      return
    }

    const mySwitchSeq = ++modeSwitchSeq
    isSwitchingMode.value = true
    try {
      const ok = await hydrateFromBackend(nextMode)
      if (ok && hadParked && phase.value === 'paused' && currentSession.value) {
        lastModeSwitchRestoredParked.value = true
      }
    } finally {
      if (mySwitchSeq === modeSwitchSeq) {
        isSwitchingMode.value = false
      }
    }
  }

  const setMode = async (target: AppMode): Promise<void> => {
    if (isSwitchingMode.value || mode.value === target || pendingSwitch.value) return
    if (phase.value === 'running' || phase.value === 'paused') {
      if (backendAvailable.value && !requireBackendOnline()) return
      const wasRunning = phase.value === 'running'
      if (wasRunning) {
        const pausedOk = await pauseFocus()
        if (!pausedOk) return
      }
      pendingSwitch.value = { target, wasRunning }
      return
    }
    await applyMode(target)
  }

  const cancelModeSwitch = async (): Promise<void> => {
    const resume = pendingSwitch.value?.wasRunning ?? false
    pendingSwitch.value = null
    if (resume && phase.value === 'paused') {
      await resumeFocus()
    }
  }

  const confirmModeSwitch = async (): Promise<boolean> => {
    if (modeSwitchConfirmInFlight || isSwitchingMode.value) return false
    const request = pendingSwitch.value
    if (!request || phase.value !== 'paused' || !currentSession.value) return false
    if (backendAvailable.value && !requireBackendOnline()) return false
    modeSwitchConfirmInFlight = true
    try {
      const scopeMode = mode.value
      const scopeUserId = currentActiveUserId()
      const snapshot: StudySession = {
        ...currentSession.value,
        status: 'paused',
      }
      try {
        window.localStorage.setItem(parkedFocusKey(scopeMode, scopeUserId), JSON.stringify(snapshot))
      } catch {
        // Leave confirmation modal open so the user can cancel without losing the timer
        return false
      }
      pendingSwitch.value = null
      await applyMode(request.target)
      return true
    } finally {
      modeSwitchConfirmInFlight = false
    }
  }

  const updateSettings = (patch: Partial<UserSetting>): Promise<boolean> => {
    const scope = preferenceKey('settings')
    const result = settingsQueue.then(() => scope === preferenceKey('settings') && saveSettings(patch))
    settingsQueue = result.then(() => {}, () => {})
    return result
  }

  const saveSettings = async (patch: Partial<UserSetting>): Promise<boolean> => {
    if (!requireBackendOnline()) return false

    const next: UserSetting = {
      ...settings.value,
      ...patch,
      userId: currentActiveUserId(),
      updatedAt: new Date().toISOString(),
    }

    if (backendAvailable.value) {
      try {
        const saved = await putUserSetting(currentActiveUserId(), {
          normalFocusMinutes: next.normalFocusMinutes,
          normalSnoozeMinutes: next.normalSnoozeMinutes,
          demoFocusSeconds: next.demoFocusSeconds,
          demoSnoozeSeconds: next.demoSnoozeSeconds,
          reminderEnabled: next.reminderEnabled,
          soundEnabled: next.soundEnabled,
        })
        if (next.userId !== currentActiveUserId()) return false
        settings.value = saved
        syncIdleClock()
        return true
      } catch (err) {
        reportBackendFailure(err)
        return false
      }
    }

    settings.value = next
    persistLocalSettings()
    syncIdleClock()
    return true
  }

  // Focus state machine actions
  const startFocus = async (): Promise<boolean> => {
    if (isSwitchingMode.value || phase.value !== 'idle' || startingFocusInFlight) return false
    if (!requireBackendOnline()) return false
    startingFocusInFlight = true
    try {
      if (settings.value.soundEnabled) {
        unlockReminderAudio()
      }

      const scopeMode = mode.value
      const scopeUserId = currentActiveUserId()
      forgetParked(scopeMode, scopeUserId)
      const startedMs = Date.now()
      const nowIso = new Date(startedMs).toISOString()
      const planned = plannedSecondsForCurrentMode()
      const session: StudySession = {
        id: makeId('sess'),
        userId: scopeUserId,
        source: scopeMode,
        status: 'running',
        plannedFocusSeconds: planned,
        elapsedFocusSeconds: 0,
        startedAt: nowIso,
        endedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      }

      const targetEndAtMs = startedMs + planned * 1000
      runTargetEndAtMs = targetEndAtMs
      runPlannedSeconds = planned
      snoozeTargetEndAtMs = null

      currentSession.value = session
      focusRemainingSeconds.value = planned
      activeReminder.value = null
      reminderPopupVisible.value = false
      activeExerciseSession.value = null
      phase.value = 'running'

      writePersistedTimerState({
        version: 1,
        mode: scopeMode,
        userId: scopeUserId,
        phase: 'running',
        sessionId: session.id,
        session,
        plannedSeconds: planned,
        elapsedBeforeRunSeconds: 0,
        startedRunAtMs: startedMs,
        targetEndAtMs,
        remainingSecondsWhenPaused: null,
        activeReminder: null,
        needsBackendCreateSync: backendAvailable.value,
        needsBackendPauseSync: false,
        updatedAtMs: startedMs,
      })

      startTickLoop()

      if (backendAvailable.value) {
        pendingCreateSessionIds.add(session.id)
        void enqueueSessionSync(session.id, async () => {
          try {
            const saved = await createSessionApi(session, { keepalive: true })
            pendingCreateSessionIds.delete(session.id)
            if (mode.value === scopeMode && currentActiveUserId() === scopeUserId) {
              upsertSessionLocal(saved)
              if (currentSession.value?.id === session.id && phase.value === 'running') {
                currentSession.value = {
                  ...saved,
                  elapsedFocusSeconds: currentSession.value.elapsedFocusSeconds,
                }
              }
              const latestSaved = readPersistedTimerState(scopeMode, scopeUserId)
              if (latestSaved && latestSaved.sessionId === session.id) {
                writePersistedTimerState({
                  ...latestSaved,
                  needsBackendCreateSync: false,
                  updatedAtMs: Date.now(),
                })
              }
            }
          } catch (err) {
            pendingCreateSessionIds.delete(session.id)
            if (isPageUnloading) return
            if (
              mode.value === scopeMode &&
              currentActiveUserId() === scopeUserId &&
              currentSession.value?.id === session.id &&
              phase.value === 'running'
            ) {
              reportBackendFailure(err)
              clearPersistedTimerState(scopeMode, scopeUserId)
              resetInFlightTimerState()
              syncIdleClock()
            }
          }
        })
      }

      return true
    } finally {
      startingFocusInFlight = false
    }
  }

  const pauseFocus = async (): Promise<boolean> => {
    if (isSwitchingMode.value || phase.value !== 'running' || !currentSession.value) return false
    if (!requireBackendOnline()) return false
    clearTick()

    const scopeMode = mode.value
    const scopeUserId = currentActiveUserId()
    const active = currentSession.value
    const planned = runPlannedSeconds || active.plannedFocusSeconds
    const frozenRemaining = Math.min(planned, Math.max(1, focusRemainingSeconds.value))
    const frozenElapsed = Math.min(planned, Math.max(0, planned - frozenRemaining))

    const pausedSession: StudySession = {
      ...active,
      status: 'paused',
      elapsedFocusSeconds: frozenElapsed,
      updatedAt: new Date().toISOString(),
    }

    // Persist paused state to localStorage SYNCHRONOUSLY BEFORE any network await
    // so immediate tab close (0ms) never reverts to running or idle.
    runTargetEndAtMs = null
    runPlannedSeconds = planned
    currentSession.value = pausedSession
    focusRemainingSeconds.value = frozenRemaining
    phase.value = 'paused'

    const needsCreate = pendingCreateSessionIds.has(active.id)
    writePersistedTimerState({
      version: 1,
      mode: scopeMode,
      userId: scopeUserId,
      phase: 'paused',
      sessionId: pausedSession.id,
      session: pausedSession,
      plannedSeconds: planned,
      elapsedBeforeRunSeconds: frozenElapsed,
      startedRunAtMs: null,
      targetEndAtMs: null,
      remainingSecondsWhenPaused: frozenRemaining,
      activeReminder: null,
      needsBackendPauseSync: backendAvailable.value,
      needsBackendCreateSync: needsCreate,
      updatedAtMs: Date.now(),
    })

    if (backendAvailable.value) {
      await enqueueSessionSync(active.id, async () => {
        try {
          const saved = await patchSessionApi(
            active.id,
            {
              status: 'paused',
              elapsedFocusSeconds: frozenElapsed,
            },
            { keepalive: true }
          )
          if (mode.value === scopeMode && currentActiveUserId() === scopeUserId) {
            upsertSessionLocal(saved)
            if (currentSession.value?.id === active.id && phase.value === 'paused') {
              currentSession.value = saved
            }
            const latestSaved = readPersistedTimerState(scopeMode, scopeUserId)
            if (latestSaved && latestSaved.sessionId === active.id && latestSaved.phase === 'paused') {
              writePersistedTimerState({
                ...latestSaved,
                session: saved,
                needsBackendPauseSync: false,
                needsBackendCreateSync: false,
                updatedAtMs: Date.now(),
              })
            }
          }
        } catch (err) {
          if (isPageUnloading) return
          reportBackendFailure(err)
        }
      })
    }

    return true
  }

  const resumeFocus = async (): Promise<boolean> => {
    if (isSwitchingMode.value || phase.value !== 'paused' || !currentSession.value) return false
    if (!requireBackendOnline()) return false
    if (settings.value.soundEnabled) {
      unlockReminderAudio()
    }

    const scopeMode = mode.value
    const scopeUserId = currentActiveUserId()
    const active = currentSession.value
    const planned = runPlannedSeconds || active.plannedFocusSeconds
    const remaining = Math.max(1, focusRemainingSeconds.value)
    const elapsedBefore = Math.min(planned, Math.max(0, planned - remaining))

    const resumedSession: StudySession = {
      ...active,
      status: 'running',
      elapsedFocusSeconds: elapsedBefore,
      updatedAt: new Date().toISOString(),
    }

    const startedMs = Date.now()
    const targetEndAtMs = startedMs + remaining * 1000
    runTargetEndAtMs = targetEndAtMs
    runPlannedSeconds = planned

    currentSession.value = resumedSession
    focusRemainingSeconds.value = remaining
    phase.value = 'running'
    forgetParked(scopeMode, scopeUserId)

    writePersistedTimerState({
      version: 1,
      mode: scopeMode,
      userId: scopeUserId,
      phase: 'running',
      sessionId: resumedSession.id,
      session: resumedSession,
      plannedSeconds: planned,
      elapsedBeforeRunSeconds: elapsedBefore,
      startedRunAtMs: startedMs,
      targetEndAtMs,
      remainingSecondsWhenPaused: null,
      activeReminder: null,
      needsBackendPauseSync: false,
      needsBackendCreateSync: pendingCreateSessionIds.has(active.id),
      updatedAtMs: startedMs,
    })

    startTickLoop()

    if (backendAvailable.value) {
      await enqueueSessionSync(active.id, async () => {
        try {
          const saved = await patchSessionApi(
            active.id,
            {
              status: 'running',
              elapsedFocusSeconds: elapsedBefore,
            },
            { keepalive: true }
          )
          if (mode.value === scopeMode && currentActiveUserId() === scopeUserId) {
            upsertSessionLocal(saved)
          }
        } catch (err) {
          if (isPageUnloading) return
          reportBackendFailure(err)
        }
      })
    }

    return true
  }

  const endFocusManually = async (): Promise<StudySession | null> => {
    if (isSwitchingMode.value) return null
    const active = currentSession.value
    const wasRunningOrPaused =
      active !== null && (phase.value === 'running' || phase.value === 'paused')
    if (wasRunningOrPaused && !requireBackendOnline()) return null

    clearTick()
    let saved: StudySession | null = null

    if (active && wasRunningOrPaused) {
      const planned = runPlannedSeconds || active.plannedFocusSeconds
      const currentElapsed =
        phase.value === 'running' && runTargetEndAtMs !== null
          ? Math.min(
              planned,
              Math.max(0, planned - Math.max(0, Math.ceil((runTargetEndAtMs - Date.now()) / 1000)))
            )
          : active.elapsedFocusSeconds
      const nowIso = new Date().toISOString()
      if (backendAvailable.value) {
        let failed = false
        await enqueueSessionSync(active.id, async () => {
          try {
            saved = await patchSessionApi(active.id, {
              status: 'ended',
              elapsedFocusSeconds: currentElapsed,
              endedAt: nowIso,
            })
            upsertSessionLocal(saved)
            void refreshServerStats()
          } catch (err) {
            failed = true
            reportBackendFailure(err)
          }
        })
        if (failed) {
          if (phase.value === 'running') startTickLoop()
          return null
        }
      } else {
        saved = {
          ...active,
          status: 'ended',
          elapsedFocusSeconds: currentElapsed,
          endedAt: nowIso,
          updatedAt: nowIso,
        }
        upsertSessionLocal(saved)
      }
    }

    clearPersistedTimerState(mode.value, currentActiveUserId())
    forgetParked(mode.value, currentActiveUserId())
    resetInFlightTimerState()
    syncIdleClock()
    return saved
  }

  const triggerReminderNowForDemo = async (): Promise<boolean> => {
    if (
      isSwitchingMode.value ||
      phase.value === 'snoozed' ||
      phase.value === 'reminding' ||
      phase.value === 'exercising'
    ) {
      return false
    }
    if (!requireBackendOnline()) return false

    clearTick()
    const scopeMode = mode.value
    const scopeUserId = currentActiveUserId()
    const nowIso = new Date().toISOString()
    const planned = plannedSecondsForCurrentMode()

    let savedSession: StudySession
    if (currentSession.value) {
      const activeId = currentSession.value.id
      const elapsed = Math.max(1, currentSession.value.elapsedFocusSeconds || planned)
      if (backendAvailable.value) {
        let result: StudySession | null = null
        await enqueueSessionSync(activeId, async () => {
          try {
            result = await patchSessionApi(activeId, {
              status: 'completed',
              elapsedFocusSeconds: elapsed,
              endedAt: nowIso,
            })
            void refreshServerStats()
          } catch (err) {
            reportBackendFailure(err)
          }
        })
        if (!result) return false
        savedSession = result
      } else {
        savedSession = {
          ...currentSession.value,
          status: 'completed',
          elapsedFocusSeconds: elapsed,
          endedAt: nowIso,
          updatedAt: nowIso,
        }
      }
    } else {
      const newSess: StudySession = {
        id: makeId('sess'),
        userId: scopeUserId,
        source: scopeMode,
        status: 'completed',
        plannedFocusSeconds: planned,
        elapsedFocusSeconds: planned,
        startedAt: new Date(Date.now() - planned * 1000).toISOString(),
        endedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      if (backendAvailable.value) {
        try {
          savedSession = await createSessionApi(newSess)
          void refreshServerStats()
        } catch (err) {
          reportBackendFailure(err)
          return false
        }
      } else {
        savedSession = newSess
      }
    }

    if (mode.value !== savedSession.source || currentActiveUserId() !== savedSession.userId) return false
    runTargetEndAtMs = null
    snoozeTargetEndAtMs = null
    currentSession.value = savedSession
    upsertSessionLocal(savedSession)
    forgetParked(scopeMode, scopeUserId)

    const claimKey = `${savedSession.id}:1:1`
    writeReminderClaim(
      claimKey,
      { claimedAt: Date.now(), triggeredAt: nowIso, ownerTabId: TAB_ID },
      scopeMode,
      scopeUserId
    )
    const remState = buildReminderState(savedSession.id, 1, 1, nowIso)
    if (settings.value.reminderEnabled) {
      activeReminder.value = remState
      reminderPopupVisible.value = true
      focusRemainingSeconds.value = 0
      phase.value = 'reminding'
      persistRemindingState(scopeMode, scopeUserId, savedSession, remState, {
        ownerTabId: TAB_ID,
        popupShownOnce: true,
      })
    } else {
      clearPersistedTimerState(scopeMode, scopeUserId)
      resetInFlightTimerState()
      syncIdleClock()
    }
    fireReminderSideEffectsOnce(remState)
    return true
  }

  const openPendingReminderCard = (): void => {
    if (phase.value !== 'reminding' || !activeReminder.value) return
    reminderPopupVisible.value = true
  }

  const selectReminderExercise = (exerciseId: string): void => {
    if (phase.value !== 'reminding' || !activeReminder.value) return
    const matched = findExerciseById(exerciseId)
    if (!matched) return
    const updated: ActiveReminderState = {
      ...activeReminder.value,
      recommendedExerciseId: matched.id,
    }
    activeReminder.value = updated
    if (currentSession.value) {
      const existingPersisted = readPersistedTimerState(mode.value, currentActiveUserId())
      persistRemindingState(mode.value, currentActiveUserId(), currentSession.value, updated, {
        ownerTabId: existingPersisted?.ownerTabId ?? TAB_ID,
        popupShownOnce: true,
      })
    }
  }

  // Reminder actions: snooze / skip / accept
  const snoozeReminder = async (): Promise<boolean> => {
    if (phase.value !== 'reminding' || !activeReminder.value) return false
    const scopeMode = mode.value
    const scopeUserId = currentActiveUserId()
    const reminder = activeReminder.value
    const sessSnapshot =
      currentSession.value ??
      sessions.value.find((s) => s.id === reminder.sessionId) ?? {
        id: reminder.sessionId,
        userId: scopeUserId,
        source: scopeMode,
        status: 'completed',
        plannedFocusSeconds: plannedSecondsForCurrentMode(),
        elapsedFocusSeconds: plannedSecondsForCurrentMode(),
        startedAt: reminder.triggeredAt,
        endedAt: reminder.triggeredAt,
        createdAt: reminder.triggeredAt,
        updatedAt: reminder.triggeredAt,
      }
    const res = await recordReminderAction(reminder, 'snooze')
    if (activeReminder.value !== reminder) return false
    if (!res.ok || !res.created) return false
    restorePageTitle()
    reminderPopupVisible.value = false
    const snoozeSec = snoozeSecondsForCurrentMode()
    const targetEnd = Date.now() + snoozeSec * 1000
    snoozeTargetEndAtMs = targetEnd
    snoozeRemainingSeconds.value = snoozeSec
    const persisted = writePersistedTimerState({
      version: 1,
      mode: scopeMode,
      userId: scopeUserId,
      phase: 'snoozed',
      sessionId: sessSnapshot.id,
      session: sessSnapshot,
      plannedSeconds: sessSnapshot.plannedFocusSeconds,
      elapsedBeforeRunSeconds: sessSnapshot.elapsedFocusSeconds,
      startedRunAtMs: null,
      targetEndAtMs: targetEnd,
      remainingSecondsWhenPaused: null,
      activeReminder: reminder,
      updatedAtMs: Date.now(),
    })
    if (!persisted) {
      useToast().showToast('浏览器无法保存延后时间，请保持页面打开', 'warning')
    }
    phase.value = 'snoozed'
    startTickLoop()
    return true
  }

  const skipReminder = async (): Promise<boolean> => {
    if (phase.value !== 'reminding' || !activeReminder.value) return false
    const reminder = activeReminder.value
    const res = await recordReminderAction(reminder, 'skip')
    if (!res.ok || !res.created || activeReminder.value !== reminder) return false
    clearPersistedTimerState(mode.value, currentActiveUserId())
    forgetParked(mode.value, currentActiveUserId())
    resetInFlightTimerState()
    syncIdleClock()
    return res.created
  }

  /**
   * Async-safe skip-and-continue: sequentially awaits exactly 1 skip log,
   * then immediately starts 1 fresh focus session, protected against rapid multi-clicks.
   */
  const skipAndContinue = async (): Promise<boolean> => {
    if (skipAndContinueInFlight || isSwitchingMode.value) return false
    if (phase.value !== 'reminding' || !activeReminder.value) return false
    skipAndContinueInFlight = true
    try {
      const skipped = await skipReminder()
      if (!skipped) return false
      return await startFocus()
    } finally {
      skipAndContinueInFlight = false
    }
  }

  const acceptReminderAndStartExercise = async (exerciseId?: string): Promise<boolean> => {
    if (phase.value !== 'reminding' || !activeReminder.value) return false
    const remSnapshot = activeReminder.value
    const target =
      (exerciseId ? findExerciseById(exerciseId) : undefined) ??
      findExerciseById(remSnapshot.recommendedExerciseId) ??
      exercises.value[0] ??
      DEFAULT_EXERCISES[0]

    const res = await recordReminderAction(remSnapshot, 'accept')
    if (!res.ok || !res.log || activeReminder.value !== remSnapshot) return false
    if (!res.created && committedActivityActionKeys.has(`rem:${res.log.id}`)) {
      return false
    }

    restorePageTitle()
    reminderPopupVisible.value = false
    clearPersistedTimerState(mode.value, currentActiveUserId())
    const countdownSec = getExerciseCountdownSeconds(target)
    exerciseLastTickMs = Date.now()
    activeExerciseSession.value = {
      actionKey: `rem:${res.log.id}`,
      sessionId: remSnapshot.sessionId,
      reminderId: res.log.id,
      exercise: target,
      startedAt: new Date().toISOString(),
      totalSeconds: countdownSec,
      remainingSeconds: countdownSec,
      paused: false,
      confirmed: committedActivityActionKeys.has(`rem:${res.log.id}`),
    }
    activeReminder.value = null
    phase.value = 'exercising'
    startTickLoop()
    return true
  }

  const startQuickExercise = (exercise: ExerciseItem) => {
    if (isSwitchingMode.value || phase.value !== 'idle') return
    clearTick()
    const countdownSec = getExerciseCountdownSeconds(exercise)
    const uid = makeId('quick')
    exerciseLastTickMs = Date.now()
    activeExerciseSession.value = {
      actionKey: `quick:${uid}`,
      sessionId: null,
      reminderId: null,
      exercise,
      startedAt: new Date().toISOString(),
      totalSeconds: countdownSec,
      remainingSeconds: countdownSec,
      paused: false,
      confirmed: false,
    }
    phase.value = 'exercising'
    startTickLoop()
  }

  const togglePauseExercise = () => {
    if (!activeExerciseSession.value) return
    activeExerciseSession.value.paused = !activeExerciseSession.value.paused
    if (!activeExerciseSession.value.paused) {
      exerciseLastTickMs = Date.now()
    }
  }

  const confirmCompleteExercise = async (): Promise<{
    committed: boolean
    reason?: 'countdown_not_finished' | 'duplicate' | 'error'
    record?: ActivityRecord
  }> => {
    const exSess = activeExerciseSession.value
    if (!exSess) return { committed: false, reason: 'duplicate' }
    if (exSess.remainingSeconds > 0) {
      return { committed: false, reason: 'countdown_not_finished' }
    }
    if (
      exSess.confirmed ||
      inFlightActivityKeys.has(exSess.actionKey) ||
      committedActivityActionKeys.has(exSess.actionKey) ||
      (exSess.reminderId && activities.value.some((a) => a.reminderId === exSess.reminderId))
    ) {
      return { committed: false, reason: 'duplicate' }
    }

    if (!requireBackendOnline()) {
      return { committed: false, reason: 'error' }
    }

    inFlightActivityKeys.add(exSess.actionKey)
    const nowIso = new Date().toISOString()
    const newRecord: ActivityRecord = {
      id: makeId('act'),
      userId: currentActiveUserId(),
      source: mode.value,
      sessionId: exSess.sessionId,
      reminderId: exSess.reminderId,
      exerciseId: exSess.exercise.id,
      exerciseTitle: exSess.exercise.title,
      startedAt: exSess.startedAt,
      completedAt: nowIso,
      durationSeconds: exSess.totalSeconds,
      createdAt: nowIso,
      updatedAt: nowIso,
    }

    try {
      let savedRecord = newRecord
      if (backendAvailable.value) {
        savedRecord = await createActivityApi(newRecord)
        void refreshServerStats()
      }

      committedActivityActionKeys.add(exSess.actionKey)
      exSess.confirmed = true
      activities.value = [savedRecord, ...activities.value]
      persistLocalActivities()

      clearTick()
      activeExerciseSession.value = null
      currentSession.value = null
      phase.value = 'idle'
      syncIdleClock()
      return { committed: true, record: savedRecord }
    } catch (err) {
      reportBackendFailure(err)
      return { committed: false, reason: 'error' }
    } finally {
      inFlightActivityKeys.delete(exSess.actionKey)
    }
  }

  const cancelExerciseWithoutLogging = () => {
    clearTick()
    activeExerciseSession.value = null
    currentSession.value = null
    phase.value = 'idle'
    syncIdleClock()
  }

  // Activity record CRUD (strictly persisted in backend mode; NO silent local fallback!)
  const addManualActivity = async (payload: {
    exerciseId: string
    exerciseTitle: string
    completedDate: string
    durationSeconds: number
  }): Promise<ActivityRecord | null> => {
    if (!requireBackendOnline()) return null

    const nowTime = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(11, 19)
    const completedAt = new Date(`${payload.completedDate}T${nowTime}+08:00`).toISOString()
    const safeDuration = Math.max(0, Math.floor(payload.durationSeconds))
    const startedAt = new Date(
      new Date(completedAt).getTime() - Math.max(1, safeDuration) * 1000
    ).toISOString()
    const nowIso = new Date().toISOString()

    const rec: ActivityRecord = {
      id: makeId('act'),
      userId: currentActiveUserId(),
      source: mode.value,
      sessionId: null,
      reminderId: null,
      exerciseId: payload.exerciseId,
      exerciseTitle: payload.exerciseTitle,
      startedAt,
      completedAt,
      durationSeconds: safeDuration,
      createdAt: nowIso,
      updatedAt: nowIso,
    }

    if (backendAvailable.value) {
      try {
        const saved = await createActivityApi(rec)
        activities.value = [saved, ...activities.value].sort((a, b) =>
          (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt)
        )
        void refreshServerStats()
        return saved
      } catch (err) {
        reportBackendFailure(err)
        return null
      }
    }

    activities.value = [rec, ...activities.value].sort((a, b) =>
      (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt)
    )
    persistLocalActivities()
    return rec
  }

  const updateActivityRecord = async (
    id: string,
    patch: {
      exerciseId?: string
      exerciseTitle?: string
      completedAt?: string | null
      durationSeconds?: number
    }
  ): Promise<boolean> => {
    if (!requireBackendOnline()) return false

    const existing = activities.value.find((item) => item.id === id)
    if (!existing) return false

    const nextExId = patch.exerciseId ?? existing.exerciseId
    const matchedEx = findExerciseById(nextExId)
    const nextTitle =
      patch.exerciseTitle ?? (patch.exerciseId && matchedEx ? matchedEx.title : existing.exerciseTitle)
    const nextDuration =
      patch.durationSeconds !== undefined
        ? Math.max(0, Math.floor(patch.durationSeconds))
        : existing.durationSeconds
    const nextCompletedAt =
      patch.completedAt !== undefined ? patch.completedAt : existing.completedAt
    const nextStartedAt =
      nextCompletedAt && nextCompletedAt < existing.startedAt
        ? new Date(new Date(nextCompletedAt).getTime() - nextDuration * 1000).toISOString()
        : existing.startedAt

    if (backendAvailable.value) {
      try {
        const saved = await patchActivityApi(id, {
          exerciseId: nextExId,
          exerciseTitle: nextTitle,
          startedAt: nextStartedAt,
          completedAt: nextCompletedAt,
          durationSeconds: nextDuration,
        })
        activities.value = activities.value
          .map((item) => (item.id === id ? saved : item))
          .sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt))
        void refreshServerStats()
        return true
      } catch (err) {
        reportBackendFailure(err)
        return false
      }
    }

    const nowIso = new Date().toISOString()
    activities.value = activities.value
      .map((item) =>
        item.id !== id
          ? item
          : {
              ...item,
              exerciseId: nextExId,
              exerciseTitle: nextTitle,
              durationSeconds: nextDuration,
              startedAt: nextStartedAt,
              completedAt: nextCompletedAt,
              updatedAt: nowIso,
            }
      )
      .sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt))
    persistLocalActivities()
    return true
  }

  const deleteActivityRecord = async (id: string): Promise<boolean> => {
    if (!requireBackendOnline()) return false

    if (backendAvailable.value) {
      try {
        await deleteActivityApi(id)
        activities.value = activities.value.filter((a) => a.id !== id)
        void refreshServerStats()
        return true
      } catch (err) {
        reportBackendFailure(err)
        return false
      }
    }

    activities.value = activities.value.filter((a) => a.id !== id)
    persistLocalActivities()
    return true
  }

  const deleteStudySession = async (id: string): Promise<boolean> => {
    if (!requireBackendOnline()) return false

    if (backendAvailable.value) {
      try {
        await deleteSessionApi(id)
      } catch (err) {
        reportBackendFailure(err)
        return false
      }
    }

    const deletedReminderIds = new Set(
      reminders.value.filter((r) => r.sessionId === id).map((r) => r.id)
    )
    if (activeReminder.value?.sessionId === id || currentSession.value?.id === id) {
      clearPersistedTimerState(mode.value, currentActiveUserId())
      forgetParked(mode.value, currentActiveUserId())
      resetInFlightTimerState()
      syncIdleClock()
    } else if (readParkedFocus(mode.value, currentActiveUserId())?.id === id) {
      forgetParked(mode.value, currentActiveUserId())
    }
    sessions.value = sessions.value.filter((s) => s.id !== id)
    reminders.value = reminders.value.filter((r) => r.sessionId !== id)
    const nowIso = new Date().toISOString()
    activities.value = activities.value.map((a) => {
      const matchesSession = a.sessionId === id
      const matchesDeletedReminder =
        a.reminderId !== null && deletedReminderIds.has(a.reminderId)
      if (matchesSession || matchesDeletedReminder) {
        return {
          ...a,
          sessionId: null,
          reminderId: null,
          updatedAt: nowIso,
        }
      }
      return a
    })
    for (const rid of deletedReminderIds) {
      committedActivityActionKeys.delete(`rem:${rid}`)
    }

    if (backendAvailable.value) {
      void refreshServerStats()
    } else {
      persistLocalSessions()
      persistLocalReminders()
      persistLocalActivities()
    }
    return true
  }

  const deleteReminderLog = async (id: string): Promise<boolean> => {
    if (!requireBackendOnline()) return false

    if (backendAvailable.value) {
      try {
        await deleteReminderApi(id)
      } catch (err) {
        reportBackendFailure(err)
        return false
      }
    }

    reminders.value = reminders.value.filter((r) => r.id !== id)
    const nowIso = new Date().toISOString()
    activities.value = activities.value.map((a) =>
      a.reminderId === id ? { ...a, reminderId: null, updatedAt: nowIso } : a
    )
    committedActivityActionKeys.delete(`rem:${id}`)

    if (backendAvailable.value) {
      void refreshServerStats()
    } else {
      persistLocalReminders()
      persistLocalActivities()
    }
    return true
  }

  // Lightweight Management Preview CRUD (local browser preview only)
  const addLocalPreviewExercise = (payload: Omit<ExerciseItem, 'id' | 'isBuiltIn'>) => {
    const newItem: ExerciseItem = {
      ...payload,
      id: makeId('ex_local'),
      isBuiltIn: false,
    }
    exerciseOverlay.value = {
      ...exerciseOverlay.value,
      custom: [newItem, ...exerciseOverlay.value.custom],
    }
    persistExerciseOverlay()
    return newItem
  }

  const updateLocalPreviewExercise = (id: string, patch: Partial<Omit<ExerciseItem, 'id'>>) => {
    const isCustom = exerciseOverlay.value.custom.some((e) => e.id === id)
    if (isCustom) {
      exerciseOverlay.value = {
        ...exerciseOverlay.value,
        custom: exerciseOverlay.value.custom.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      }
    } else {
      const base =
        exerciseOverlay.value.overrides[id] ??
        serverExercises.value.find((e) => e.id === id) ??
        DEFAULT_EXERCISES.find((e) => e.id === id)
      if (base) {
        exerciseOverlay.value = {
          ...exerciseOverlay.value,
          overrides: {
            ...exerciseOverlay.value.overrides,
            [id]: { ...base, ...patch },
          },
        }
      }
    }
    persistExerciseOverlay()
  }

  const deleteLocalPreviewExercise = (id: string) => {
    const isCustom = exerciseOverlay.value.custom.some((e) => e.id === id)
    if (isCustom) {
      exerciseOverlay.value = {
        ...exerciseOverlay.value,
        custom: exerciseOverlay.value.custom.filter((e) => e.id !== id),
      }
    } else if (!exerciseOverlay.value.hiddenIds.includes(id)) {
      exerciseOverlay.value = {
        ...exerciseOverlay.value,
        hiddenIds: [...exerciseOverlay.value.hiddenIds, id],
      }
    }
    persistExerciseOverlay()
  }

  const restoreDefaultExercises = () => {
    exerciseOverlay.value = { custom: [], overrides: {}, hiddenIds: [] }
    persistExerciseOverlay()
  }

  // Independent Reset & Clear Actions
  const resetDemoDataOnly = async (): Promise<boolean> => {
    if (!requireBackendOnline()) return false
    const targetUid = activeUserIdFor('demo')

    if (backendAvailable.value) {
      try {
        await resetUserDataApi(targetUid, 'demo', 'reseed')
        forgetDelay('demo')
        forgetParked('demo', targetUid)
        clearPersistedTimerState('demo', targetUid)
        clearReminderClaims('demo', targetUid)
        if (mode.value === 'demo') {
          resetInFlightTimerState()
          await hydrateFromBackend()
        } else if (authUser.value) {
          // Refresh shared settings row so demoFocusSeconds/demoSnoozeSeconds stay in sync
          settings.value = await getUserSetting(targetUid)
        }
        return true
      } catch (err) {
        reportBackendFailure(err)
        return false
      }
    }

    writeJson(keyFor('demo', 'settings'), defaultSettingsFor('demo'))
    writeJson(keyFor('demo', 'sessions'), clone(INITIAL_DEMO_SESSIONS))
    writeJson(keyFor('demo', 'reminders'), clone(INITIAL_DEMO_REMINDERS))
    forgetDelay('demo')
    forgetParked('demo', targetUid)
    clearPersistedTimerState('demo', targetUid)
    clearReminderClaims('demo', targetUid)
    writeJson(keyFor('demo', 'activities'), clone(INITIAL_DEMO_RECORDS))
    writeJson(keyFor('demo', 'feedbacks'), [])

    if (mode.value === 'demo') {
      resetInFlightTimerState()
      loadLocalModeData('demo')
    }
    return true
  }

  const clearModeDataOnly = async (targetMode: AppMode): Promise<boolean> => {
    if (!requireBackendOnline()) return false
    const targetUid = activeUserIdFor(targetMode)

    if (backendAvailable.value) {
      try {
        await resetUserDataApi(targetUid, targetMode, 'clear')
        forgetDelay(targetMode)
        forgetParked(targetMode, targetUid)
        clearPersistedTimerState(targetMode, targetUid)
        clearReminderClaims(targetMode, targetUid)
        if (mode.value === targetMode) {
          resetInFlightTimerState()
          sessions.value = []
          reminders.value = []
          activities.value = []
          feedbacks.value = []
          committedReminderKeys.clear()
          committedActivityActionKeys.clear()
          syncIdleClock()
          void refreshServerStats()
        }
        return true
      } catch (err) {
        reportBackendFailure(err)
        return false
      }
    }

    writeJson(keyFor(targetMode, 'sessions'), [])
    writeJson(keyFor(targetMode, 'reminders'), [])
    forgetDelay(targetMode)
    forgetParked(targetMode, targetUid)
    clearPersistedTimerState(targetMode, targetUid)
    clearReminderClaims(targetMode, targetUid)
    writeJson(keyFor(targetMode, 'activities'), [])
    writeJson(keyFor(targetMode, 'feedbacks'), [])

    if (mode.value === targetMode) {
      resetInFlightTimerState()
      sessions.value = []
      reminders.value = []
      activities.value = []
      feedbacks.value = []
      syncIdleClock()
    }
    return true
  }

  const resetCurrentModeSettingsOnly = async (): Promise<boolean> => {
    const defaults = defaultSettingsFor(mode.value, currentActiveUserId())
    // Preserve shared reminderEnabled / soundEnabled preferences; reset only current mode's durations.
    const patch: Partial<UserSetting> =
      mode.value === 'demo'
        ? {
            demoFocusSeconds: defaults.demoFocusSeconds,
            demoSnoozeSeconds: defaults.demoSnoozeSeconds,
          }
        : {
            normalFocusMinutes: defaults.normalFocusMinutes,
            normalSnoozeMinutes: defaults.normalSnoozeMinutes,
          }
    return updateSettings(patch)
  }

  const addFeedback = async (
    content: string,
    rating: number | null
  ): Promise<UserFeedback | null> => {
    const trimmed = content.trim()
    if (!trimmed) return null
    if (!requireBackendOnline()) return null

    if (backendAvailable.value) {
      try {
        const saved = await createFeedbackApi({
          id: makeId('fb'),
          userId: currentActiveUserId(),
          source: mode.value,
          rating,
          content: trimmed,
        })
        feedbacks.value = [saved, ...feedbacks.value]
        return saved
      } catch (err) {
        reportBackendFailure(err)
        return null
      }
    }

    const item: UserFeedback = {
      id: makeId('fb'),
      userId: guestUserIdFor(mode.value),
      source: mode.value,
      rating,
      content: trimmed,
      createdAt: new Date().toISOString(),
    }
    feedbacks.value = [item, ...feedbacks.value]
    persistLocalFeedbacks()
    return item
  }

  // Auth actions (only active in Backend Persistence Mode)
  const loginWithPassword = async (username: string, password: string): Promise<AuthUser> => {
    if (!backendOnline.value) {
      throw new ApiClientError(0, 'SERVICE_UNAVAILABLE', SERVICE_UNAVAILABLE_MESSAGE)
    }
    const res = await loginAccount({ username, password })
    pendingSwitch.value = null
    authUser.value = res.user
    resetInFlightTimerState()
    await hydrateFromBackend()
    return res.user
  }

  const registerStudent = async (
    username: string,
    password: string,
    displayName?: string
  ): Promise<AuthUser> => {
    if (!backendOnline.value) {
      throw new ApiClientError(0, 'SERVICE_UNAVAILABLE', SERVICE_UNAVAILABLE_MESSAGE)
    }
    const res = await registerAccount({ username, password, displayName })
    pendingSwitch.value = null
    authUser.value = res.user
    resetInFlightTimerState()
    await hydrateFromBackend()
    return res.user
  }

  const logoutAccount = async (): Promise<void> => {
    try {
      await logoutAccountApi()
    } catch {
      // Even if logout call fails due to disconnect, clear client identity cleanly
    }
    pendingSwitch.value = null
    authUser.value = null
    resetInFlightTimerState()
    if (backendOnline.value) {
      await hydrateFromBackend()
    }
  }

  const retryBackendConnection = async (): Promise<boolean> => {
    const ok = await checkBackendHealth(2000)
    if (!ok) {
      backendOnline.value = false
      backendErrorMessage.value = BACKEND_OFFLINE_BANNER_MESSAGE
      return false
    }
    backendOnline.value = true
    backendErrorMessage.value = ''
    try {
      const me = await getAuthMe({ suppressDisabledHook: true })
      authUser.value = me.authenticated && me.user ? me.user : null
    } catch (err) {
      authUser.value = null
      if (isDisabledAccountError(err)) {
        try {
          await logoutAccountApi()
        } catch {
          // ignore
        }
        const { showToast } = useToast()
        showToast(DISABLED_ACCOUNT_TOAST, 'error', 5000)
      }
    }
    await hydrateFromBackend()
    return true
  }

  // Contract §4.2: Real-time derived DailyStats for last 7 days (Asia/Shanghai UTC+8)
  const dailyStats7d = computed<DailyStats[]>(() => {
    const dates = getRecentShanghaiDates(7)
    return dates.map((date) => {
      const daySessions = sessions.value.filter(
        (s) =>
          (s.status === 'completed' || s.status === 'ended') &&
          s.elapsedFocusSeconds > 0 &&
          s.endedAt !== null &&
          toShanghaiDateKey(s.endedAt) === date
      )
      const focusSeconds = daySessions.reduce((sum, s) => sum + s.elapsedFocusSeconds, 0)

      const completedBreakCount = activities.value.filter(
        (a) => a.completedAt !== null && toShanghaiDateKey(a.completedAt) === date
      ).length

      const skippedBreakCount = reminders.value.filter(
        (r) => r.action === 'skip' && toShanghaiDateKey(r.triggeredAt) === date
      ).length

      const snoozedBreakCount = reminders.value.filter(
        (r) => r.action === 'snooze' && toShanghaiDateKey(r.triggeredAt) === date
      ).length

      const denom = completedBreakCount + skippedBreakCount
      const breakCompletionRate = denom > 0 ? completedBreakCount / denom : null

      return {
        date,
        focusSeconds,
        focusSessionCount: daySessions.length,
        completedBreakCount,
        skippedBreakCount,
        snoozedBreakCount,
        breakCompletionRate,
      }
    })
  })

  // Overall interval summary (strictly Σcompleted / (Σcompleted + Σskipped), never simple avg!)
  const overallSummary = computed(() => {
    const days = dailyStats7d.value
    const todayDate = days[days.length - 1]?.date ?? toShanghaiDateKey(new Date())
    const todayStats = days[days.length - 1] ?? {
      date: todayDate,
      focusSeconds: 0,
      focusSessionCount: 0,
      completedBreakCount: 0,
      skippedBreakCount: 0,
      snoozedBreakCount: 0,
      breakCompletionRate: null,
    }

    const validSessions = sessions.value.filter(
      (s) => (s.status === 'completed' || s.status === 'ended') && s.elapsedFocusSeconds > 0
    )
    const totalFocusSeconds = validSessions.reduce((sum, s) => sum + s.elapsedFocusSeconds, 0)
    const completedBreakCount = activities.value.filter((a) => a.completedAt !== null).length
    const skippedBreakCount = reminders.value.filter((r) => r.action === 'skip').length
    const snoozedBreakCount = reminders.value.filter((r) => r.action === 'snooze').length

    const denominator = completedBreakCount + skippedBreakCount
    const breakCompletionRate = denominator > 0 ? completedBreakCount / denominator : null

    const totalExerciseSeconds = activities.value
      .filter((a) => a.completedAt !== null)
      .reduce((sum, a) => sum + a.durationSeconds, 0)

    const hasAny7dData = days.some(
      (d) =>
        d.focusSeconds > 0 ||
        d.completedBreakCount > 0 ||
        d.skippedBreakCount > 0 ||
        d.snoozedBreakCount > 0
    )

    const todayDenom = todayStats.completedBreakCount + todayStats.skippedBreakCount

    return {
      totalFocusSeconds,
      totalFocusMinutes: Math.round(totalFocusSeconds / 60),
      focusSessionCount: validSessions.length,
      completedBreakCount,
      skippedBreakCount,
      snoozedBreakCount,
      denominator,
      breakCompletionRate,
      completionRateDisplay: formatRateDisplay(breakCompletionRate),
      denominatorText: `已完成 ${completedBreakCount} / ${denominator} 次（跳过 ${skippedBreakCount} 次${snoozedBreakCount > 0 ? `，延后 ${snoozedBreakCount} 次不计入分母` : ''}）`,
      totalExerciseSeconds,
      todayStats,
      todayFocusMinutes: Math.round(todayStats.focusSeconds / 60),
      todayDenominatorText: `今日已完成 ${todayStats.completedBreakCount} / ${todayDenom} 次（跳过 ${todayStats.skippedBreakCount} 次）`,
      hasAny7dData,
    }
  })

  // Category distribution for completed activities
  const categoryDistribution = computed(() => {
    const counts: Record<ExerciseCategory, number> = {
      cervical: 0,
      eye: 0,
      shoulder: 0,
      wrist: 0,
      ankle: 0,
      breathing: 0,
    }

    for (const act of activities.value) {
      if (act.completedAt === null) continue
      const ex = findExerciseById(act.exerciseId)
      const cat: ExerciseCategory = ex?.category ?? 'cervical'
      counts[cat] += 1
    }

    return (Object.keys(counts) as ExerciseCategory[])
      .map((cat) => ({
        category: cat,
        name: CATEGORY_STYLE_META[cat].label,
        value: counts[cat],
        color: CATEGORY_STYLE_META[cat].color,
      }))
      .filter((item) => item.value > 0)
  })

  return {
    runtimeEntry,
    backendAvailable,
    booting,
    backendChecked,
    backendOnline,
    backendDisconnected,
    backendErrorMessage,
    isHydrating,
    isSwitchingMode,
    authUser,
    isAdmin,
    activeUserId,
    mode,
    isDemoMode,
    settings,
    exercises,
    sessions,
    reminders,
    activities,
    feedbacks,
    phase,
    currentSession,
    focusTotalSeconds,
    focusRemainingSeconds,
    focusProgressPercent,
    snoozeRemainingSeconds,
    activeReminder,
    reminderPopupVisible,
    activeExerciseSession,
    dailyStats7d,
    serverDailyStats7d,
    overallSummary,
    categoryDistribution,
    findExerciseById,
    getExerciseCountdownSeconds,
    setMode,
    pendingSwitch,
    lastModeSwitchRestoredParked,
    confirmModeSwitch,
    cancelModeSwitch,
    skipAndContinue,
    updateSettings,
    startFocus,
    pauseFocus,
    resumeFocus,
    endFocusManually,
    triggerReminderNowForDemo,
    openPendingReminderCard,
    selectReminderExercise,
    snoozeReminder,
    cancelSnooze,
    toggleNotifications,
    notificationEnabled,
    permission,
    skipReminder,
    acceptReminderAndStartExercise,
    startQuickExercise,
    togglePauseExercise,
    confirmCompleteExercise,
    cancelExerciseWithoutLogging,
    addManualActivity,
    updateActivityRecord,
    deleteActivityRecord,
    deleteStudySession,
    deleteReminderLog,
    addLocalPreviewExercise,
    updateLocalPreviewExercise,
    deleteLocalPreviewExercise,
    restoreDefaultExercises,
    resetDemoDataOnly,
    clearModeDataOnly,
    resetCurrentModeSettingsOnly,
    addFeedback,
    loginWithPassword,
    registerStudent,
    logoutAccount,
    refreshExercisesFromBackend,
    retryBackendConnection,
    hydrateFromBackend,
  }
}
