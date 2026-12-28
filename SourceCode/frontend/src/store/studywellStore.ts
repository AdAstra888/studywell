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
    color: '#2e7d63',
    bgClass: 'bg-emerald-50 border-emerald-200',
    textClass: 'text-emerald-700',
  },
  eye: {
    label: EXERCISE_CATEGORY_LABELS.eye,
    color: '#0284c7',
    bgClass: 'bg-sky-50 border-sky-200',
    textClass: 'text-sky-700',
  },
  shoulder: {
    label: EXERCISE_CATEGORY_LABELS.shoulder,
    color: '#d97706',
    bgClass: 'bg-amber-50 border-amber-200',
    textClass: 'text-amber-700',
  },
  wrist: {
    label: EXERCISE_CATEGORY_LABELS.wrist,
    color: '#7c3aed',
    bgClass: 'bg-violet-50 border-violet-200',
    textClass: 'text-violet-700',
  },
  ankle: {
    label: EXERCISE_CATEGORY_LABELS.ankle,
    color: '#0d9488',
    bgClass: 'bg-teal-50 border-teal-200',
    textClass: 'text-teal-700',
  },
  breathing: {
    label: EXERCISE_CATEGORY_LABELS.breathing,
    color: '#e11d48',
    bgClass: 'bg-rose-50 border-rose-200',
    textClass: 'text-rose-700',
  },
}

const ACTIVE_MODE_KEY = 'studywell_active_mode_v1'
const LOCAL_EXERCISE_PREVIEW_KEY = 'studywell_local_exercise_preview_v1'
const DISABLED_ACCOUNT_TOAST = '当前账号已被管理员禁用，已退出登录'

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

// In-memory action locks for anti-duplicate rapid click protection & re-entrancy guards
const committedReminderKeys = new Set<string>()
const committedActivityActionKeys = new Set<string>()
const inFlightActivityKeys = new Set<string>()
const inFlightReminderKeys = new Set<string>()

let tickId: number | null = null
const booting = ref(true)
let settingsQueue = Promise.resolve()
let initialized = false
let bootPromise: Promise<void> | null = null
let hydrateSeq = 0
let handlingDisabledAccount = false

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
  phase.value = 'idle'
  currentSession.value = null
  activeReminder.value = null
  activeExerciseSession.value = null
  snoozeRemainingSeconds.value = 0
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

function rebuildIdempotencySets() {
  restorePreferences()
  committedReminderKeys.clear()
  committedActivityActionKeys.clear()
  for (const r of reminders.value) {
    committedReminderKeys.add(`${r.sessionId}:${r.roundNo}:${r.attemptNo}`)
  }
  for (const a of activities.value) {
    if (a.reminderId) committedActivityActionKeys.add(`rem:${a.reminderId}`)
  }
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

async function hydrateFromBackend(): Promise<void> {
  if (!backendAvailable.value || !backendOnline.value) return
  const mySeq = ++hydrateSeq
  const targetMode = mode.value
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

    if (mySeq !== hydrateSeq) return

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
      const [s2, sess2, rem2, act2, fb2, stats2] = await Promise.all([
        getUserSetting(targetUid),
        listSessions(targetUid, 'demo'),
        listReminders(targetUid, 'demo'),
        listActivities(targetUid, 'demo'),
        listFeedbacksApi(targetUid, 'demo'),
        getDailyStatsApi(targetUid, 'demo'),
      ])
      if (mySeq !== hydrateSeq) return
      settings.value = s2
      serverExercises.value = exRes
      sessions.value = sess2
      reminders.value = rem2
      activities.value = act2
      feedbacks.value = fb2
      serverDailyStats7d.value = stats2
      rebuildIdempotencySets()
      syncIdleClock()
      return
    }

    settings.value = settingRes
    serverExercises.value = exRes
    sessions.value = sessRes
    reminders.value = remRes
    activities.value = actRes
    feedbacks.value = fbRes
    serverDailyStats7d.value = statsRes
    rebuildIdempotencySets()
    syncIdleClock()
  } catch (err) {
    if (mySeq === hydrateSeq) {
      reportBackendFailure(err)
    }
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
const pageTitle = document.title
let deadline = 0
let stored = false

function preferenceKey(kind: string, target = mode.value) {
  return ['studywell', runtimeEntry.value, target, activeUserIdFor(target), kind].join(':')
}

function checkPermission() {
  permission.value = window.isSecureContext && 'Notification' in window
    ? Notification.permission : 'unsupported'
}

async function toggleNotifications() {
  const key = preferenceKey('notification')
  checkPermission()
  const enable = !notificationEnabled.value || permission.value !== 'granted'
  if (enable && permission.value === 'default') {
    try { permission.value = await Notification.requestPermission() }
    catch { permission.value = 'unsupported' }
  }
  if (key !== preferenceKey('notification')) return
  notificationEnabled.value = enable && permission.value === 'granted'
  writeRaw(key, String(notificationEnabled.value))
}

function forgetDelay(target = mode.value) {
  writeRaw(preferenceKey('delay', target), 'null')
}

function cancelSnooze() {
  if (phase.value !== 'snoozed') return
  forgetDelay()
  resetInFlightTimerState()
  syncIdleClock()
}

function updateDelay() {
  const prev = activeReminder.value
  if (phase.value !== 'snoozed' || !prev) return
  if (stored && readJsonStrict<{ deadline: number } | null>(preferenceKey('delay'), null)?.deadline !== deadline) {
    resetInFlightTimerState()
    syncIdleClock()
    return
  }
  snoozeRemainingSeconds.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
  if (!snoozeRemainingSeconds.value) {
    // Serialize consumption across open tabs where Web Locks are available.
    const key = preferenceKey('delay')
    const consume = () => {
      if (prev !== activeReminder.value || phase.value !== 'snoozed') return
      if (stored && readJsonStrict<{ deadline: number } | null>(key, null)?.deadline !== deadline) {
        resetInFlightTimerState()
        syncIdleClock()
        return
      }
      forgetDelay()
      triggerReminderForSession(prev.sessionId, prev.roundNo, prev.attemptNo + 1)
    }
    if (navigator.locks && stored) void navigator.locks.request(key, consume).catch(consume)
    else consume()
  }
}

function restorePreferences() {
  checkPermission()
  notificationEnabled.value = readRaw(preferenceKey('notification')) === 'true' && permission.value === 'granted'
  if (phase.value !== 'idle') return
  const pending = readJsonStrict<{ deadline: number, reminder: ActiveReminderState } | null>(preferenceKey('delay'), null)
  if (!pending?.reminder || !Number.isSafeInteger(pending.deadline)) return
  const rem = pending.reminder
  if (!sessions.value.some(s => s.id === rem.sessionId) ||
      !reminders.value.some(r => r.sessionId === rem.sessionId && r.roundNo === rem.roundNo &&
        r.attemptNo === rem.attemptNo && r.action === 'snooze')) {
    forgetDelay()
    return
  }
  stored = true
  deadline = pending.deadline
  activeReminder.value = rem
  phase.value = 'snoozed'
  startTickLoop()
  updateDelay()
}

function triggerReminderForSession(sessionId: string, roundNo: number, attemptNo: number) {
  clearTick()
  if (settings.value.soundEnabled) {
    playReminderChime()
  }
  if (document.hidden) document.title = '休息时间到了 · ' + pageTitle
  checkPermission()
  if (notificationEnabled.value && permission.value === 'granted') {
    try {
      const notice = new Notification('学憩 · 休息时间到了', { silent: true, tag: preferenceKey('break') })
      notice.onclick = () => { window.focus(); notice.close() }
    } catch {
      useToast().showToast('浏览器无法显示系统通知，请检查站点权限或使用页面弹窗', 'warning')
    }
  }
  if (!settings.value.reminderEnabled) {
    resetInFlightTimerState()
    syncIdleClock()
    return
  }
  const rec = pickRecommendedExercise()
  activeReminder.value = {
    sessionId,
    roundNo,
    attemptNo,
    triggeredAt: new Date().toISOString(),
    recommendedExerciseId: rec.id,
    reasonText:
      attemptNo > 1
        ? `延后提醒已到点（本轮第 ${attemptNo} 次柔和提醒），起身活动保护视力与肩颈吧`
        : '本轮专注已达成，给自己一小段微运动放松一下吧',
  }
  phase.value = 'reminding'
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

async function handleNaturalFocusCompletion(active: StudySession): Promise<void> {
  const nowIso = new Date().toISOString()
  const finished: StudySession = {
    ...active,
    status: 'completed',
    elapsedFocusSeconds: active.plannedFocusSeconds,
    endedAt: nowIso,
    updatedAt: nowIso,
  }

  if (backendAvailable.value) {
    if (!requireBackendOnline()) {
      resetInFlightTimerState()
      syncIdleClock()
      return
    }
    try {
      const saved = await patchSessionApi(active.id, {
        status: 'completed',
        elapsedFocusSeconds: active.plannedFocusSeconds,
        endedAt: nowIso,
      })
      if (currentSession.value !== active) return
      currentSession.value = saved
      upsertSessionLocal(saved)
      void refreshServerStats()
    } catch (err) {
      reportBackendFailure(err)
      resetInFlightTimerState()
      syncIdleClock()
      return
    }
  } else {
    currentSession.value = finished
    upsertSessionLocal(finished)
  }

  triggerReminderForSession(finished.id, 1, 1)
}

function startTickLoop() {
  clearTick()
  tickId = window.setInterval(() => {
    if (phase.value === 'running' && currentSession.value) {
      if (focusRemainingSeconds.value <= 1) {
        focusRemainingSeconds.value = 0
        clearTick()
        const active = currentSession.value
        void handleNaturalFocusCompletion(active)
      } else {
        focusRemainingSeconds.value -= 1
        const nextElapsed = Math.min(
          currentSession.value.plannedFocusSeconds,
          currentSession.value.elapsedFocusSeconds + 1
        )
        currentSession.value = {
          ...currentSession.value,
          elapsedFocusSeconds: nextElapsed,
          updatedAt: new Date().toISOString(),
        }
      }
      return
    }

    if (phase.value === 'snoozed') {
      updateDelay()
      return
    }

    if (phase.value === 'exercising' && activeExerciseSession.value) {
      if (!activeExerciseSession.value.paused && activeExerciseSession.value.remainingSeconds > 0) {
        activeExerciseSession.value.remainingSeconds -= 1
      }
    }
  }, 1000)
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
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        document.title = pageTitle
        checkPermission()
        updateDelay()
      }
    })
    window.addEventListener('storage', e => {
      if (e.key === preferenceKey('delay')) updateDelay()
    })
    void bootStoreOnce().finally(() => { booting.value = false })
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

  // Mode switching (strictly isolated namespaces)
  const setMode = async (nextMode: AppMode): Promise<void> => {
    if (mode.value === nextMode) return
    resetInFlightTimerState()
    mode.value = nextMode
    if (!backendAvailable.value) {
      writeRaw(ACTIVE_MODE_KEY, nextMode)
      loadLocalModeData(nextMode)
      return
    }
    writeRaw(ACTIVE_MODE_KEY, nextMode)
    if (backendOnline.value) {
      await hydrateFromBackend()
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
    if (phase.value !== 'idle') return false
    if (!requireBackendOnline()) return false
    if (settings.value.soundEnabled) {
      unlockReminderAudio()
    }

    const nowIso = new Date().toISOString()
    const planned = plannedSecondsForCurrentMode()
    const session: StudySession = {
      id: makeId('sess'),
      userId: currentActiveUserId(),
      source: mode.value,
      status: 'running',
      plannedFocusSeconds: planned,
      elapsedFocusSeconds: 0,
      startedAt: nowIso,
      endedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    }

    if (backendAvailable.value) {
      try {
        const saved = await createSessionApi(session)
        currentSession.value = saved
      } catch (err) {
        reportBackendFailure(err)
        return false
      }
    } else {
      currentSession.value = session
    }

    focusRemainingSeconds.value = planned
    activeReminder.value = null
    activeExerciseSession.value = null
    phase.value = 'running'
    startTickLoop()
    return true
  }

  const pauseFocus = async (): Promise<boolean> => {
    if (phase.value !== 'running' || !currentSession.value) return false
    if (!requireBackendOnline()) return false
    clearTick()
    const active = currentSession.value

    if (backendAvailable.value) {
      try {
        const saved = await patchSessionApi(active.id, {
          status: 'paused',
          elapsedFocusSeconds: active.elapsedFocusSeconds,
        })
        currentSession.value = saved
        phase.value = 'paused'
        return true
      } catch (err) {
        reportBackendFailure(err)
        if (phase.value === 'running') startTickLoop()
        return false
      }
    }

    currentSession.value = {
      ...active,
      status: 'paused',
      updatedAt: new Date().toISOString(),
    }
    phase.value = 'paused'
    return true
  }

  const resumeFocus = async (): Promise<boolean> => {
    if (phase.value !== 'paused' || !currentSession.value) return false
    if (!requireBackendOnline()) return false
    if (settings.value.soundEnabled) {
      unlockReminderAudio()
    }
    const active = currentSession.value

    if (backendAvailable.value) {
      try {
        const saved = await patchSessionApi(active.id, {
          status: 'running',
          elapsedFocusSeconds: active.elapsedFocusSeconds,
        })
        currentSession.value = saved
      } catch (err) {
        reportBackendFailure(err)
        return false
      }
    } else {
      currentSession.value = {
        ...active,
        status: 'running',
        updatedAt: new Date().toISOString(),
      }
    }

    phase.value = 'running'
    startTickLoop()
    return true
  }

  const endFocusManually = async (): Promise<StudySession | null> => {
    const active = currentSession.value
    const wasRunningOrPaused =
      active !== null && (phase.value === 'running' || phase.value === 'paused')
    if (wasRunningOrPaused && !requireBackendOnline()) return null

    clearTick()
    let saved: StudySession | null = null

    if (active && wasRunningOrPaused) {
      const nowIso = new Date().toISOString()
      if (backendAvailable.value) {
        try {
          saved = await patchSessionApi(active.id, {
            status: 'ended',
            elapsedFocusSeconds: active.elapsedFocusSeconds,
            endedAt: nowIso,
          })
          upsertSessionLocal(saved)
          void refreshServerStats()
        } catch (err) {
          reportBackendFailure(err)
          if (phase.value === 'running') startTickLoop()
          return null
        }
      } else {
        saved = {
          ...active,
          status: 'ended',
          endedAt: nowIso,
          updatedAt: nowIso,
        }
        upsertSessionLocal(saved)
      }
    }

    currentSession.value = null
    activeReminder.value = null
    snoozeRemainingSeconds.value = 0
    phase.value = 'idle'
    syncIdleClock()
    return saved
  }

  const triggerReminderNowForDemo = async (): Promise<boolean> => {
    if (phase.value === 'snoozed' || phase.value === 'reminding' || phase.value === 'exercising') return false
    if (!requireBackendOnline()) return false

    clearTick()
    const nowIso = new Date().toISOString()
    const planned = plannedSecondsForCurrentMode()

    let savedSession: StudySession
    if (currentSession.value) {
      const elapsed = Math.max(1, currentSession.value.elapsedFocusSeconds || planned)
      if (backendAvailable.value) {
        try {
          savedSession = await patchSessionApi(currentSession.value.id, {
            status: 'completed',
            elapsedFocusSeconds: elapsed,
            endedAt: nowIso,
          })
          void refreshServerStats()
        } catch (err) {
          reportBackendFailure(err)
          return false
        }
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
        userId: currentActiveUserId(),
        source: mode.value,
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
    currentSession.value = savedSession
    upsertSessionLocal(savedSession)
    triggerReminderForSession(savedSession.id, 1, 1)
    return true
  }

  // Reminder actions: snooze / skip / accept
  const snoozeReminder = async (): Promise<boolean> => {
    if (phase.value !== 'reminding' || !activeReminder.value) return false
    const reminder = activeReminder.value
    const res = await recordReminderAction(reminder, 'snooze')
    if (activeReminder.value !== reminder) return false
    if (!res.ok || !res.created) return false
    snoozeRemainingSeconds.value = snoozeSecondsForCurrentMode()
    deadline = Date.now() + snoozeRemainingSeconds.value * 1000
    const key = preferenceKey('delay')
    const payload = JSON.stringify({ deadline, reminder })
    writeRaw(key, payload)
    stored = readRaw(key) === payload
    if (!stored) useToast().showToast('浏览器无法保存延后时间，请保持页面打开', 'warning')
    phase.value = 'snoozed'
    startTickLoop()
    return true
  }

  const skipReminder = async (): Promise<boolean> => {
    if (phase.value !== 'reminding' || !activeReminder.value) return false
    const reminder = activeReminder.value
    const res = await recordReminderAction(reminder, 'skip')
    if (!res.ok || !res.created || activeReminder.value !== reminder) return false
    clearTick()
    activeReminder.value = null
    currentSession.value = null
    phase.value = 'idle'
    syncIdleClock()
    return res.created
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

    const countdownSec = getExerciseCountdownSeconds(target)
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
    if (phase.value !== 'idle') return
    clearTick()
    const countdownSec = getExerciseCountdownSeconds(exercise)
    const uid = makeId('quick')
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
    if (activeReminder.value?.sessionId === id) cancelSnooze()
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

    if (backendAvailable.value) {
      const targetUid = activeUserIdFor('demo')
      try {
        await resetUserDataApi(targetUid, 'demo', 'reseed')
        forgetDelay('demo')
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

    if (backendAvailable.value) {
      const targetUid = activeUserIdFor(targetMode)
      try {
        await resetUserDataApi(targetUid, targetMode, 'clear')
        forgetDelay(targetMode)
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
    activeExerciseSession,
    dailyStats7d,
    serverDailyStats7d,
    overallSummary,
    categoryDistribution,
    findExerciseById,
    getExerciseCountdownSeconds,
    setMode,
    updateSettings,
    startFocus,
    pauseFocus,
    resumeFocus,
    endFocusManually,
    triggerReminderNowForDemo,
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
