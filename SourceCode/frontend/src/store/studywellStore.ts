import { computed, ref } from 'vue'
import {
  EXERCISE_CATEGORY_LABELS,
  type ActivityRecord,
  type AppMode,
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

interface LocalExercisePreviewOverlay {
  custom: ExerciseItem[]
  overrides: Record<string, ExerciseItem>
  hiddenIds: string[]
}

function prefixFor(targetMode: AppMode): string {
  return targetMode === 'demo' ? DEMO_STORAGE_PREFIX : NORMAL_STORAGE_PREFIX
}

function userIdFor(targetMode: AppMode): string {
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

function defaultSettingsFor(targetMode: AppMode): UserSetting {
  return {
    ...DEFAULT_DEMO_SETTINGS,
    userId: userIdFor(targetMode),
    updatedAt: new Date().toISOString(),
  }
}

function loadInitialMode(): AppMode {
  const saved = readRaw(ACTIVE_MODE_KEY)
  if (saved === 'demo' || saved === 'normal') return saved
  return 'demo'
}

// Singleton reactive state
const mode = ref<AppMode>(loadInitialMode())
const settings = ref<UserSetting>(defaultSettingsFor(mode.value))
const sessions = ref<StudySession[]>([])
const reminders = ref<ReminderLog[]>([])
const activities = ref<ActivityRecord[]>([])
const feedbacks = ref<UserFeedback[]>([])

// Built-in exercises remain read-only (`DEFAULT_EXERCISES`), local preview overlay adds CRUD support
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

// In-memory action locks for anti-duplicate rapid click protection
const committedReminderKeys = new Set<string>()
const committedActivityActionKeys = new Set<string>()

let tickId: number | null = null
let initialized = false

function clearTick() {
  if (tickId !== null) {
    window.clearInterval(tickId)
    tickId = null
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

/**
 * Contract §5.2 strictly enforced:
 * ONLY seed initial demo data when a localStorage key is literally `null` (never initialized).
 * If a key exists with `'[]'` (explicitly cleared), keep it empty across refreshes!
 */
function ensureModeStorageInitialized(targetMode: AppMode) {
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

// A parked focus session is separate from completed history and scoped to its mode.
const pendingSwitch = ref<{ target: AppMode; wasRunning: boolean } | null>(null)
const parkedKey = (m: AppMode) => prefixFor(m) + 'pausedFocus'
function forgetParked(m: AppMode) {
  writeJson(parkedKey(m), null)
}

function restoreParked(m: AppMode) {
  const saved = readJsonStrict<StudySession | null>(parkedKey(m), null)
  if (!saved || saved.source !== m || saved.status !== 'paused' ||
      !Number.isInteger(saved.plannedFocusSeconds) || !Number.isInteger(saved.elapsedFocusSeconds) ||
      saved.elapsedFocusSeconds < 0 || saved.elapsedFocusSeconds >= saved.plannedFocusSeconds ||
      sessions.value.some(s => s.id === saved.id)) return
  currentSession.value = saved
  focusRemainingSeconds.value = saved.plannedFocusSeconds - saved.elapsedFocusSeconds
  phase.value = 'paused'
}

function loadModeData(targetMode: AppMode) {
  ensureModeStorageInitialized(targetMode)

  settings.value = {
    ...defaultSettingsFor(targetMode),
    ...readJsonStrict<Partial<UserSetting>>(keyFor(targetMode, 'settings'), {}),
    userId: userIdFor(targetMode),
  }
  sessions.value = readJsonStrict<StudySession[]>(keyFor(targetMode, 'sessions'), [])
  reminders.value = readJsonStrict<ReminderLog[]>(keyFor(targetMode, 'reminders'), [])
  activities.value = readJsonStrict<ActivityRecord[]>(keyFor(targetMode, 'activities'), [])
  feedbacks.value = readJsonStrict<UserFeedback[]>(keyFor(targetMode, 'feedbacks'), [])

  // Hydrate idempotency sets from persisted logs
  for (const r of reminders.value) {
    committedReminderKeys.add(`${r.sessionId}:${r.roundNo}:${r.attemptNo}`)
  }
  for (const a of activities.value) {
    if (a.reminderId) committedActivityActionKeys.add(`rem:${a.reminderId}`)
  }

  restoreParked(targetMode)
  syncIdleClock()
}

function persistSettings() {
  writeJson(keyFor(mode.value, 'settings'), settings.value)
}

function persistSessions() {
  writeJson(keyFor(mode.value, 'sessions'), sessions.value)
}

function persistReminders() {
  writeJson(keyFor(mode.value, 'reminders'), reminders.value)
}

function persistActivities() {
  writeJson(keyFor(mode.value, 'activities'), activities.value)
}

function persistFeedbacks() {
  writeJson(keyFor(mode.value, 'feedbacks'), feedbacks.value)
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
  const hidden = new Set(exerciseOverlay.value.hiddenIds)
  const builtIns = DEFAULT_EXERCISES.filter((ex) => !hidden.has(ex.id)).map(
    (ex) => exerciseOverlay.value.overrides[ex.id] ?? ex
  )
  return [...exerciseOverlay.value.custom, ...builtIns]
})

function findExerciseById(id: string): ExerciseItem | undefined {
  return exercises.value.find((e) => e.id === id) ?? DEFAULT_EXERCISES.find((e) => e.id === id)
}

function pickRecommendedExercise(): ExerciseItem {
  const list = exercises.value.length > 0 ? exercises.value : DEFAULT_EXERCISES
  const idx = activities.value.length % list.length
  return list[idx] ?? DEFAULT_EXERCISES[0]
}

function triggerReminderForSession(sessionId: string, roundNo: number, attemptNo: number) {
  clearTick()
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

function upsertSession(session: StudySession) {
  const exists = sessions.value.some((s) => s.id === session.id)
  if (exists) {
    sessions.value = sessions.value.map((s) => (s.id === session.id ? { ...session } : s))
  } else {
    sessions.value = [{ ...session }, ...sessions.value]
  }
  persistSessions()
}

function startTickLoop() {
  clearTick()
  tickId = window.setInterval(() => {
    if (phase.value === 'running' && currentSession.value) {
      if (focusRemainingSeconds.value <= 1) {
        focusRemainingSeconds.value = 0
        const nowIso = new Date().toISOString()
        const finished: StudySession = {
          ...currentSession.value,
          status: 'completed',
          elapsedFocusSeconds: currentSession.value.plannedFocusSeconds,
          endedAt: nowIso,
          updatedAt: nowIso,
        }
        currentSession.value = finished
        upsertSession(finished)

        if (settings.value.reminderEnabled) {
          triggerReminderForSession(finished.id, 1, 1)
        } else {
          clearTick()
          currentSession.value = null
          phase.value = 'idle'
          syncIdleClock()
        }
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

    if (phase.value === 'snoozed' && activeReminder.value) {
      if (snoozeRemainingSeconds.value <= 1) {
        snoozeRemainingSeconds.value = 0
        const prev = activeReminder.value
        triggerReminderForSession(prev.sessionId, prev.roundNo, prev.attemptNo + 1)
      } else {
        snoozeRemainingSeconds.value -= 1
      }
      return
    }

    if (phase.value === 'exercising' && activeExerciseSession.value) {
      if (!activeExerciseSession.value.paused && activeExerciseSession.value.remainingSeconds > 0) {
        activeExerciseSession.value.remainingSeconds -= 1
      }
    }
  }, 1000)
}

function recordReminderAction(
  remState: ActiveReminderState,
  action: ReminderAction
): { created: boolean; log: ReminderLog } {
  const uniqueKey = `${remState.sessionId}:${remState.roundNo}:${remState.attemptNo}`
  const existing = reminders.value.find(
    (r) =>
      r.sessionId === remState.sessionId &&
      r.roundNo === remState.roundNo &&
      r.attemptNo === remState.attemptNo
  )
  if (existing || committedReminderKeys.has(uniqueKey)) {
    return {
      created: false,
      log:
        existing ??
        ({
          id: makeId('rem'),
          userId: userIdFor(mode.value),
          sessionId: remState.sessionId,
          source: mode.value,
          roundNo: remState.roundNo,
          attemptNo: remState.attemptNo,
          action,
          triggeredAt: remState.triggeredAt,
          respondedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
        } as ReminderLog),
    }
  }

  committedReminderKeys.add(uniqueKey)
  const nowIso = new Date().toISOString()
  const log: ReminderLog = {
    id: makeId('rem'),
    userId: userIdFor(mode.value),
    sessionId: remState.sessionId,
    source: mode.value,
    roundNo: remState.roundNo,
    attemptNo: remState.attemptNo,
    action,
    triggeredAt: remState.triggeredAt,
    respondedAt: nowIso,
    createdAt: nowIso,
  }
  reminders.value = [log, ...reminders.value]
  persistReminders()
  return { created: true, log }
}

export function useStudyWellStore() {
  if (!initialized) {
    initialized = true
    loadExerciseOverlay()
    loadModeData(mode.value)
  }

  const isDemoMode = computed(() => mode.value === 'demo')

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
  const applyMode = (nextMode: AppMode) => {
    if (mode.value === nextMode) return
    clearTick()
    phase.value = 'idle'
    currentSession.value = null
    activeReminder.value = null
    activeExerciseSession.value = null
    snoozeRemainingSeconds.value = 0
    mode.value = nextMode
    try {
      window.localStorage.setItem(ACTIVE_MODE_KEY, nextMode)
    } catch {
      // ignore
    }
    loadModeData(nextMode)
  }

  const updateSettings = (patch: Partial<UserSetting>) => {
    settings.value = {
      ...settings.value,
      ...patch,
      userId: userIdFor(mode.value),
      updatedAt: new Date().toISOString(),
    }
    persistSettings()
    syncIdleClock()
  }

  // Focus state machine actions (with rapid-click guard)
  const startFocus = (): boolean => {
    if (phase.value !== 'idle') return false
    const nowIso = new Date().toISOString()
    const planned = plannedSecondsForCurrentMode()
    const session: StudySession = {
      id: makeId('sess'),
      userId: userIdFor(mode.value),
      source: mode.value,
      status: 'running',
      plannedFocusSeconds: planned,
      elapsedFocusSeconds: 0,
      startedAt: nowIso,
      endedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    }
    currentSession.value = session
    focusRemainingSeconds.value = planned
    activeReminder.value = null
    activeExerciseSession.value = null
    phase.value = 'running'
    startTickLoop()
    return true
  }

  const pauseFocus = () => {
    if (phase.value !== 'running' || !currentSession.value) return
    clearTick()
    currentSession.value = {
      ...currentSession.value,
      status: 'paused',
      updatedAt: new Date().toISOString(),
    }
    phase.value = 'paused'
  }

  const resumeFocus = () => {
    if (phase.value !== 'paused' || !currentSession.value) return
    currentSession.value = {
      ...currentSession.value,
      status: 'running',
      updatedAt: new Date().toISOString(),
    }
    forgetParked(mode.value)
    phase.value = 'running'
    startTickLoop()
  }

  const setMode = (target: AppMode) => {
    if (target === mode.value || pendingSwitch.value) return
    if (phase.value === 'running' || phase.value === 'paused') {
      const wasRunning = phase.value === 'running'
      if (wasRunning) pauseFocus()
      pendingSwitch.value = { target, wasRunning }
      return
    }
    applyMode(target)
  }

  const cancelModeSwitch = () => {
    const resume = pendingSwitch.value?.wasRunning
    pendingSwitch.value = null
    if (resume) resumeFocus()
  }

  const confirmModeSwitch = (): boolean => {
    const request = pendingSwitch.value
    if (!request || phase.value !== 'paused' || !currentSession.value) return false
    try {
      window.localStorage.setItem(parkedKey(mode.value), JSON.stringify(currentSession.value))
    } catch {
      // Leave the dialog open so the user can cancel without losing the timer.
      return false
    }
    pendingSwitch.value = null
    applyMode(request.target)
    return true
  }

  /**
   * Contract B10: Manual End transitions active session to terminal `ended` state,
   * persists exact `elapsedFocusSeconds` (excluding paused time), and does NOT duplicate reminders.
   */
  const endFocusManually = (): StudySession | null => {
    clearTick()
    const active = currentSession.value
    let saved: StudySession | null = null
    if (active && (phase.value === 'running' || phase.value === 'paused')) {
      const nowIso = new Date().toISOString()
      saved = {
        ...active,
        status: 'ended',
        endedAt: nowIso,
        updatedAt: nowIso,
      }
      upsertSession(saved)
      forgetParked(mode.value)
    }
    currentSession.value = null
    activeReminder.value = null
    snoozeRemainingSeconds.value = 0
    phase.value = 'idle'
    syncIdleClock()
    return saved
  }

  const triggerReminderNowForDemo = () => {
    if (phase.value === 'reminding' || phase.value === 'exercising') return
    clearTick()
    const nowIso = new Date().toISOString()
    const planned = plannedSecondsForCurrentMode()
    const session: StudySession = currentSession.value
      ? {
          ...currentSession.value,
          status: 'completed',
          elapsedFocusSeconds: Math.max(1, currentSession.value.elapsedFocusSeconds || planned),
          endedAt: nowIso,
          updatedAt: nowIso,
        }
      : {
          id: makeId('sess'),
          userId: userIdFor(mode.value),
          source: mode.value,
          status: 'completed',
          plannedFocusSeconds: planned,
          elapsedFocusSeconds: planned,
          startedAt: new Date(Date.now() - planned * 1000).toISOString(),
          endedAt: nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
        }
    currentSession.value = session
    upsertSession(session)
    forgetParked(mode.value)
    triggerReminderForSession(session.id, 1, 1)
  }

  // Reminder actions: snooze / skip / accept
  const snoozeReminder = (): boolean => {
    if (phase.value !== 'reminding' || !activeReminder.value) return false
    const { created } = recordReminderAction(activeReminder.value, 'snooze')
    if (!created) return false
    snoozeRemainingSeconds.value = snoozeSecondsForCurrentMode()
    phase.value = 'snoozed'
    startTickLoop()
    return true
  }

  const skipReminder = (): boolean => {
    if (phase.value !== 'reminding' || !activeReminder.value) return false
    const { created } = recordReminderAction(activeReminder.value, 'skip')
    clearTick()
    activeReminder.value = null
    currentSession.value = null
    phase.value = 'idle'
    syncIdleClock()
    return created
  }

  // Reuse both transitions: commit exactly one skip, then start a fresh timed session.
  const skipAndContinue = () => skipReminder() && startFocus()

  const acceptReminderAndStartExercise = (exerciseId?: string): boolean => {
    if (phase.value !== 'reminding' || !activeReminder.value) return false
    const target =
      (exerciseId ? findExerciseById(exerciseId) : undefined) ??
      findExerciseById(activeReminder.value.recommendedExerciseId) ??
      exercises.value[0] ??
      DEFAULT_EXERCISES[0]

    const { created, log } = recordReminderAction(activeReminder.value, 'accept')
    if (!created && committedActivityActionKeys.has(`rem:${log.id}`)) {
      return false
    }

    const countdownSec = getExerciseCountdownSeconds(target)
    activeExerciseSession.value = {
      actionKey: `rem:${log.id}`,
      sessionId: activeReminder.value.sessionId,
      reminderId: log.id,
      exercise: target,
      startedAt: new Date().toISOString(),
      totalSeconds: countdownSec,
      remainingSeconds: countdownSec,
      paused: false,
      confirmed: committedActivityActionKeys.has(`rem:${log.id}`),
    }
    activeReminder.value = null
    phase.value = 'exercising'
    startTickLoop()
    return true
  }

  const startQuickExercise = (exercise: ExerciseItem) => {
    if (phase.value === 'exercising') return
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

  /**
   * Contract B4 & B6:
   * - Countdown must reach 0 before confirming completion (`remainingSeconds === 0`)
   * - Strictly idempotent on `actionKey` & `reminderId` (spam clicks commit at most 1 record)
   * - `durationSeconds` stores actual countdown seconds (demo: 5s, normal: exercise.durationSeconds)
   */
  const confirmCompleteExercise = (): {
    committed: boolean
    reason?: 'countdown_not_finished' | 'duplicate'
    record?: ActivityRecord
  } => {
    const exSess = activeExerciseSession.value
    if (!exSess) return { committed: false, reason: 'duplicate' }
    if (exSess.remainingSeconds > 0) {
      return { committed: false, reason: 'countdown_not_finished' }
    }
    if (
      exSess.confirmed ||
      committedActivityActionKeys.has(exSess.actionKey) ||
      (exSess.reminderId && activities.value.some((a) => a.reminderId === exSess.reminderId))
    ) {
      return { committed: false, reason: 'duplicate' }
    }

    committedActivityActionKeys.add(exSess.actionKey)
    exSess.confirmed = true

    const nowIso = new Date().toISOString()
    const newRecord: ActivityRecord = {
      id: makeId('act'),
      userId: userIdFor(mode.value),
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

    activities.value = [newRecord, ...activities.value]
    persistActivities()

    clearTick()
    activeExerciseSession.value = null
    currentSession.value = null
    phase.value = 'idle'
    syncIdleClock()
    return { committed: true, record: newRecord }
  }

  const cancelExerciseWithoutLogging = () => {
    clearTick()
    activeExerciseSession.value = null
    currentSession.value = null
    phase.value = 'idle'
    syncIdleClock()
  }

  // Activity record CRUD (manual add / edit / delete -> instant reactive recalculation)
  const addManualActivity = (payload: {
    exerciseId: string
    exerciseTitle: string
    completedDate: string // YYYY-MM-DD (UTC+8)
    durationSeconds: number
  }): ActivityRecord => {
    const nowTime = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(11, 19)
    const completedAt = new Date(`${payload.completedDate}T${nowTime}+08:00`).toISOString()
    const startedAt = new Date(
      new Date(completedAt).getTime() - Math.max(1, payload.durationSeconds) * 1000
    ).toISOString()
    const nowIso = new Date().toISOString()

    const rec: ActivityRecord = {
      id: makeId('act'),
      userId: userIdFor(mode.value),
      source: mode.value,
      sessionId: null,
      reminderId: null,
      exerciseId: payload.exerciseId,
      exerciseTitle: payload.exerciseTitle,
      startedAt,
      completedAt,
      durationSeconds: Math.max(0, Math.floor(payload.durationSeconds)),
      createdAt: nowIso,
      updatedAt: nowIso,
    }
    activities.value = [rec, ...activities.value].sort((a, b) =>
      (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt)
    )
    persistActivities()
    return rec
  }

  const updateActivityRecord = (
    id: string,
    patch: {
      exerciseId?: string
      exerciseTitle?: string
      completedAt?: string | null
      durationSeconds?: number
    }
  ) => {
    const nowIso = new Date().toISOString()
    activities.value = activities.value
      .map((item) => {
        if (item.id !== id) return item
        const nextExId = patch.exerciseId ?? item.exerciseId
        const matchedEx = findExerciseById(nextExId)
        const nextTitle =
          patch.exerciseTitle ?? (patch.exerciseId && matchedEx ? matchedEx.title : item.exerciseTitle)
        const nextDuration =
          patch.durationSeconds !== undefined
            ? Math.max(0, Math.floor(patch.durationSeconds))
            : item.durationSeconds
        const nextCompletedAt =
          patch.completedAt !== undefined ? patch.completedAt : item.completedAt
        const nextStartedAt =
          nextCompletedAt && nextCompletedAt < item.startedAt
            ? new Date(new Date(nextCompletedAt).getTime() - nextDuration * 1000).toISOString()
            : item.startedAt

        return {
          ...item,
          exerciseId: nextExId,
          exerciseTitle: nextTitle,
          durationSeconds: nextDuration,
          startedAt: nextStartedAt,
          completedAt: nextCompletedAt,
          updatedAt: nowIso,
        }
      })
      .sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt))
    persistActivities()
  }

  const deleteActivityRecord = (id: string) => {
    activities.value = activities.value.filter((a) => a.id !== id)
    persistActivities()
  }

  const deleteStudySession = (id: string) => {
    const deletedReminderIds = new Set(
      reminders.value.filter((r) => r.sessionId === id).map((r) => r.id)
    )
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
    persistSessions()
    persistReminders()
    persistActivities()
  }

  const deleteReminderLog = (id: string) => {
    reminders.value = reminders.value.filter((r) => r.id !== id)
    const nowIso = new Date().toISOString()
    activities.value = activities.value.map((a) =>
      a.reminderId === id ? { ...a, reminderId: null, updatedAt: nowIso } : a
    )
    committedActivityActionKeys.delete(`rem:${id}`)
    persistReminders()
    persistActivities()
  }

  // Lightweight Management Preview CRUD (never mutates DEFAULT_EXERCISES constant)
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
      const base = exerciseOverlay.value.overrides[id] ?? DEFAULT_EXERCISES.find((e) => e.id === id)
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

  // Contract §5.4: Independent Reset & Clear Actions
  const resetDemoDataOnly = () => {
    forgetParked('demo')
    writeJson(keyFor('demo', 'settings'), defaultSettingsFor('demo'))
    writeJson(keyFor('demo', 'sessions'), clone(INITIAL_DEMO_SESSIONS))
    writeJson(keyFor('demo', 'reminders'), clone(INITIAL_DEMO_REMINDERS))
    writeJson(keyFor('demo', 'activities'), clone(INITIAL_DEMO_RECORDS))
    writeJson(keyFor('demo', 'feedbacks'), [])

    if (mode.value === 'demo') {
      clearTick()
      phase.value = 'idle'
      currentSession.value = null
      activeReminder.value = null
      activeExerciseSession.value = null
      snoozeRemainingSeconds.value = 0
      committedReminderKeys.clear()
      committedActivityActionKeys.clear()
      loadModeData('demo')
    }
  }

  /**
   * Contract §5.2 & §5.4:
   * Explicitly writes `'[]'` to target mode's sessions/reminders/activities/feedbacks
   * while keeping settings intact and NEVER touching the other mode!
   */
  const clearModeDataOnly = (targetMode: AppMode) => {
    forgetParked(targetMode)
    writeJson(keyFor(targetMode, 'sessions'), [])
    writeJson(keyFor(targetMode, 'reminders'), [])
    writeJson(keyFor(targetMode, 'activities'), [])
    writeJson(keyFor(targetMode, 'feedbacks'), [])

    if (mode.value === targetMode) {
      clearTick()
      phase.value = 'idle'
      currentSession.value = null
      activeReminder.value = null
      activeExerciseSession.value = null
      snoozeRemainingSeconds.value = 0
      sessions.value = []
      reminders.value = []
      activities.value = []
      feedbacks.value = []
      syncIdleClock()
    }
  }

  const resetCurrentModeSettingsOnly = () => {
    settings.value = defaultSettingsFor(mode.value)
    persistSettings()
    syncIdleClock()
  }

  const addFeedback = (content: string, rating: number | null) => {
    const item: UserFeedback = {
      id: makeId('fb'),
      userId: userIdFor(mode.value),
      source: mode.value,
      rating,
      content: content.trim(),
      createdAt: new Date().toISOString(),
    }
    feedbacks.value = [item, ...feedbacks.value]
    persistFeedbacks()
    return item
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

    // Also include all records in current mode for total counts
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
    overallSummary,
    categoryDistribution,
    findExerciseById,
    getExerciseCountdownSeconds,
    setMode,
    pendingSwitch,
    confirmModeSwitch,
    cancelModeSwitch,
    skipAndContinue,
    updateSettings,
    startFocus,
    pauseFocus,
    resumeFocus,
    endFocusManually,
    triggerReminderNowForDemo,
    snoozeReminder,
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
  }
}
