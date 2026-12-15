import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react"
import {
  Activity, ArrowLeftRight, BookOpen, CalendarRange,
  Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy,
  GripVertical, House, Layers3, PanelLeftOpen, Pencil, Plus, Search, Trash2, Users, X
} from "lucide-react"
import type {
  AdminBootstrap, LoadEntry, PlannerCommand, PlannerGroup, ScheduleBootstrap,
  ScheduleEvent
} from "./types"
import { CreateEventDialog } from "./CreateEventDialog"
import { navigateAdmin } from "./adminNavigation"
import { AdminNavIcon, AdminSidebar } from "./AdminSidebar"
import { formatGroupLabel } from "./groupDisplay"
const NoticePage = lazy(() => import("./NoticePage").then((page) => ({ default: page.NoticePage })))
const NoticeExportPage = lazy(() => import("./NoticePage").then((page) => ({ default: page.NoticeExportPage })))
const WorkloadPage = lazy(() => import("./WorkloadPage").then((page) => ({ default: page.WorkloadPage })))
const TeachersPage = lazy(() => import("./TeachersPage").then((page) => ({ default: page.TeachersPage })))
const ReferencePage = lazy(() => import("./SystemPages").then((page) => ({ default: page.ReferencePage })))
const ExcelImportPage = lazy(() => import("./SystemPages").then((page) => ({ default: page.ExcelImportPage })))
const MonitoringPage = lazy(() => import("./SystemPages").then((page) => ({ default: page.MonitoringPage })))
const StudentGroupsPage = lazy(() => import("./StudentGroupsPage").then((page) => ({ default: page.StudentGroupsPage })))
const OverviewPage = lazy(() => import("./OverviewPage").then((page) => ({ default: page.OverviewPage })))
const AggregateSchedulePage = lazy(() => import("./AggregateSchedulePage").then((page) => ({ default: page.AggregateSchedulePage })))
const AccountsPage = lazy(() => import("./AccountsPage").then((page) => ({ default: page.AccountsPage })))
const AccountCredentialPage = lazy(() => import("./AccountsPage").then((page) => ({ default: page.AccountCredentialPage })))
const HolidaysPage = lazy(() => import("./HolidaysPage").then((page) => ({ default: page.HolidaysPage })))
const WeekCalendarPage = lazy(() => import("./WeekCalendarPage").then((page) => ({ default: page.WeekCalendarPage })))
const PeriodSettingsPage = lazy(() => import("./PeriodSettingsPage").then((page) => ({ default: page.PeriodSettingsPage })))
const SemestersPage = lazy(() => import("./SemestersPage").then((page) => ({ default: page.SemestersPage })))
const StudentGroupSemestersPage = lazy(() => import("./StudentGroupSemestersPage").then((page) => ({ default: page.StudentGroupSemestersPage })))
const WeekdayTransfersPage = lazy(() => import("./WeekdayTransfersPage"))
const LessonTransfersPage = lazy(() => import("./LessonTransfersPage"))
const RoomReservationsPage = lazy(() => import("./RoomReservationsPage").then((page) => ({ default: page.RoomReservationsPage })))
const ScheduleTeacherWishesPage = lazy(() => import("./ScheduleTeacherWishesPage").then((page) => ({ default: page.ScheduleTeacherWishesPage })))
const ScheduleAnalysisPage = lazy(() => import("./ScheduleAnalysisPage").then((page) => ({ default: page.ScheduleAnalysisPage })))
const ScheduleGenerationPage = lazy(() => import("./ScheduleGenerationPage").then((page) => ({ default: page.ScheduleGenerationPage })))
const ScheduleCombinedReviewPage = lazy(() => import("./ScheduleCombinedReviewPage").then((page) => ({ default: page.ScheduleCombinedReviewPage })))

const weekdayNames = ["", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"]
const weekdayShort = ["", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"]

type ScheduleViewSnapshot = {
  href: string
  day: number
  windowX: number
  windowY: number
  groupQuery: string
  loadQuery: string
  gridQuery: string
  courseFilter: string
  pageSize: number
  groupPage: number
  selectedEventId: string | null
  selectedLoadId: number | null
  selectedEventIds: string[]
  scroll: Array<{ selector: string; index: number; left: number; top: number }>
}

const scheduleViewStorageKey = "admin.schedule-view.v1"
const schedulePanelsStorageKey = "admin.schedule-panels.v1"
const adminScrollStorageKey = "admin.page-scroll.v1"
const adminRailStorageKey = "admin.nav-rail-collapsed.v2"
const scheduleScrollSelectors = [".table-scroll", ".load-list", ".faculty-choice-list", ".choice-cards"]

type SchedulePanelState = { semester?: boolean; faculty?: boolean; groups?: boolean; workload?: boolean; faculties?: Record<string, boolean> }

function readSchedulePanelState(): SchedulePanelState {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(schedulePanelsStorageKey) || "null")
    if (!value || typeof value !== "object" || Array.isArray(value)) return {}
    const candidate = value as Record<string, unknown>
    const faculties = candidate.faculties && typeof candidate.faculties === "object" && !Array.isArray(candidate.faculties)
      ? Object.fromEntries(Object.entries(candidate.faculties).filter(([, open]) => typeof open === "boolean")) as Record<string, boolean>
      : undefined
    return {
      ...(typeof candidate.semester === "boolean" ? { semester: candidate.semester } : {}),
      ...(typeof candidate.faculty === "boolean" ? { faculty: candidate.faculty } : {}),
      ...(typeof candidate.groups === "boolean" ? { groups: candidate.groups } : {}),
      ...(typeof candidate.workload === "boolean" ? { workload: candidate.workload } : {}),
      ...(faculties ? { faculties } : {})
    }
  } catch {
    return {}
  }
}

function saveSchedulePanelState(update: Partial<SchedulePanelState>) {
  try {
    const current = readSchedulePanelState()
    sessionStorage.setItem(schedulePanelsStorageKey, JSON.stringify({
      ...current,
      ...update,
      ...(update.faculties ? { faculties: { ...current.faculties, ...update.faculties } } : {})
    }))
  } catch {
    // The schedule remains usable if browser storage is unavailable.
  }
}

function persistOpenSchedulePanels() {
  const page = document.querySelector<HTMLElement>(".schedule-page")
  const sections = page?.querySelectorAll<HTMLDetailsElement>(".context-sections > .context-section")
  const semester = sections?.item(0)
  const faculty = sections?.item(1)
  const groups = page?.querySelector<HTMLDetailsElement>("#group-context")
  const workload = page?.querySelector<HTMLElement>(".load-panel")
  const faculties = Object.fromEntries(
    Array.from(page?.querySelectorAll<HTMLDetailsElement>(".faculty-choice[data-faculty-id]") || [], (section) => [section.dataset.facultyId || "", section.open]).filter(([id]) => id)
  )
  saveSchedulePanelState({
    ...(semester ? { semester: semester.open } : {}),
    ...(faculty ? { faculty: faculty.open } : {}),
    ...(groups ? { groups: groups.open } : {}),
    ...(workload ? { workload: !workload.classList.contains("load-panel--collapsed") } : {}),
    faculties
  })
}

function readRailCollapsed() {
  try {
    return sessionStorage.getItem(adminRailStorageKey) === "1"
  } catch {
    return false
  }
}

function readScheduleViewSnapshot(): ScheduleViewSnapshot | null {
  try {
    const value = sessionStorage.getItem(scheduleViewStorageKey)
    if (!value) return null
    const snapshot: unknown = JSON.parse(value)
    if (!snapshot || typeof snapshot !== "object") return null
    const candidate = snapshot as Partial<ScheduleViewSnapshot>
    const isNumber = (value: unknown) => typeof value === "number" && Number.isFinite(value)
    const isString = (value: unknown) => typeof value === "string"
    const scrollIsValid = Array.isArray(candidate.scroll) && candidate.scroll.every((position) =>
      position && typeof position.selector === "string" && Number.isInteger(position.index) && position.index >= 0 &&
      isNumber(position.left) && isNumber(position.top)
    )
    if (
      candidate.href !== `${window.location.pathname}${window.location.search}` ||
      !Number.isInteger(candidate.day) || candidate.day! < 1 || candidate.day! > 6 ||
      !isNumber(candidate.windowX) || !isNumber(candidate.windowY) ||
      !isString(candidate.groupQuery) || !isString(candidate.loadQuery) || !isString(candidate.gridQuery) ||
      !isString(candidate.courseFilter) || ![10, 20, 50].includes(candidate.pageSize!) ||
      !Number.isInteger(candidate.groupPage) || candidate.groupPage! < 1 ||
      !(candidate.selectedEventId === null || isString(candidate.selectedEventId)) ||
      !(candidate.selectedLoadId === null || isNumber(candidate.selectedLoadId)) ||
      !Array.isArray(candidate.selectedEventIds) || !candidate.selectedEventIds.every(isString) || !scrollIsValid
    ) return null
    return candidate as ScheduleViewSnapshot
  } catch {
    return null
  }
}

function saveScheduleViewSnapshot(snapshot: Omit<ScheduleViewSnapshot, "windowX" | "windowY" | "scroll">) {
  try {
    const scroll = scheduleScrollSelectors.flatMap((selector) =>
      Array.from(document.querySelectorAll<HTMLElement>(selector), (element, index) => ({
        selector, index, left: element.scrollLeft, top: element.scrollTop
      }))
    )
    sessionStorage.setItem(scheduleViewStorageKey, JSON.stringify({
      ...snapshot, windowX: window.scrollX, windowY: window.scrollY, scroll
    } satisfies ScheduleViewSnapshot))
  } catch {
    // The save still succeeds if the browser blocks session storage.
  }
}

const adminParentByPage: Record<string, string> = {
  student_groups: "resources",
  student_group_semesters: "resources",
  holidays: "calendar",
  week_calendar: "calendar",
  period_settings: "calendar",
  semesters: "calendar",
  room_reservations: "calendar",
  weekday_transfers: "calendar",
  lesson_transfers: "calendar",
  schedule_teacher_wishes: "schedule",
  schedule_analysis: "schedule",
  schedule_generation: "schedule",
  schedule_combined_review: "schedule",
  account_credential: "accounts",
  notice_export: "notice"
}

export function AdminApp({ bootstrap, isNavigating = false, navigationLabel = "Загружаем раздел", navigationError = "" }: { bootstrap: AdminBootstrap; isNavigating?: boolean; navigationLabel?: string; navigationError?: string }) {
  const [routePending, setRoutePending] = useState(false)
  const [railCollapsed, setRailCollapsed] = useState(readRailCollapsed)
  const navigationBusy = routePending || isNavigating

  useEffect(() => {
    const startIfNavigating = (event: Event) => {
      queueMicrotask(() => {
        if (!event.defaultPrevented) setRoutePending(true)
      })
    }
    const onClick = (event: globalThis.MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const target = event.target
      if (!(target instanceof Element)) return
      const link = target.closest<HTMLAnchorElement>("a[href]")
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return
      const destination = new URL(link.href, window.location.href)
      if (destination.origin !== window.location.origin) return
      if (destination.pathname === window.location.pathname && destination.search === window.location.search && destination.hash) return
      startIfNavigating(event)
    }
    const onSubmit = (event: globalThis.SubmitEvent) => {
      const form = event.target
      if (!(form instanceof HTMLFormElement) || (form.target && form.target !== "_self")) return
      startIfNavigating(event)
    }
    const resetOnRestore = () => setRoutePending(false)
    const finishNavigation = () => setRoutePending(false)
    document.addEventListener("click", onClick, true)
    document.addEventListener("submit", onSubmit, true)
    window.addEventListener("pageshow", resetOnRestore)
    window.addEventListener("admin:navigation-complete", finishNavigation)
    return () => {
      document.removeEventListener("click", onClick, true)
      document.removeEventListener("submit", onSubmit, true)
      window.removeEventListener("pageshow", resetOnRestore)
      window.removeEventListener("admin:navigation-complete", finishNavigation)
    }
  }, [])

  useLayoutEffect(() => {
    const restore = () => {
      try {
        const raw = sessionStorage.getItem(adminScrollStorageKey)
        sessionStorage.removeItem(adminScrollStorageKey)
        if (!raw) return
        const snapshot: unknown = JSON.parse(raw)
        if (!snapshot || typeof snapshot !== "object") return
        const saved = snapshot as { pathname?: unknown; top?: unknown; left?: unknown; savedAt?: unknown; sections?: unknown }
        if (saved.pathname !== window.location.pathname || typeof saved.top !== "number" || typeof saved.left !== "number" || typeof saved.savedAt !== "number" || Date.now() - saved.savedAt > 60_000) return
        window.scrollTo({ left: saved.left, top: saved.top, behavior: "auto" })
        if (Array.isArray(saved.sections)) saved.sections.forEach((section) => {
          if (!section || typeof section !== "object") return
          const value = section as { selector?: unknown; index?: unknown; top?: unknown; left?: unknown }
          if (typeof value.selector !== "string" || typeof value.index !== "number" || typeof value.top !== "number" || typeof value.left !== "number") return
          document.querySelectorAll<HTMLElement>(value.selector).item(value.index)?.scrollTo({ left: value.left, top: value.top, behavior: "auto" })
        })
      } catch {
        try { sessionStorage.removeItem(adminScrollStorageKey) } catch { /* Storage can be unavailable. */ }
      }
    }
    const remember = () => {
      try {
        const selectors = [".resource-table-card", ".reservation-grid-wrap", ".teachers-directory-list", ".group-cards", ".holiday-grid-scroll", ...scheduleScrollSelectors]
        const sections = selectors.flatMap((selector) => Array.from(document.querySelectorAll<HTMLElement>(selector), (element, index) => ({ selector, index, top: element.scrollTop, left: element.scrollLeft })))
        sessionStorage.setItem(adminScrollStorageKey, JSON.stringify({ pathname: window.location.pathname, top: window.scrollY, left: window.scrollX, savedAt: Date.now(), sections }))
      } catch { /* The page still works if storage is unavailable. */ }
    }
    window.addEventListener("pagehide", remember)
    restore()
    return () => window.removeEventListener("pagehide", remember)
  }, [bootstrap.page])
  const activeKey = adminParentByPage[bootstrap.page] || bootstrap.page
  return (
    <div className={`admin-react-shell${railCollapsed ? " is-rail-collapsed" : ""}`} aria-busy={navigationBusy}>
      <div className="admin-route-progress" data-active={navigationBusy} aria-hidden="true"><span /></div>
      <div className="admin-navigation-status" data-active={navigationBusy} role="status" aria-live="polite" aria-atomic="true" aria-hidden={!navigationBusy}>
        <span className="button-spinner" aria-hidden="true" />{navigationLabel}
      </div>
      <a className="skip-link" href="#admin-main">Перейти к основному содержимому</a>
      <AdminSidebar
        bootstrap={bootstrap}
        activeKey={activeKey}
        collapsed={railCollapsed}
        onToggleCollapse={() => {
          const nextCollapsed = !railCollapsed
          setRailCollapsed(nextCollapsed)
          try { sessionStorage.setItem(adminRailStorageKey, nextCollapsed ? "1" : "0") } catch { /* The navigation remains usable if storage is unavailable. */ }
        }}
      />

      <main className="admin-main" id="admin-main" data-page={bootstrap.page} tabIndex={-1}>
        <header className="admin-topbar">
          <a className="admin-topbar__home" href="/" aria-label="Вернуться на обычные страницы">
            <House size={16} aria-hidden="true" />
            <span>Обычные страницы</span>
          </a>
        </header>
        {navigationError && <p className="admin-navigation-error" role="alert">{navigationError}</p>}
        {bootstrap.page === "schedule" ? <SchedulePage bootstrap={bootstrap} navigationPending={navigationBusy} />
          : bootstrap.page === "schedule_analysis" ? <LazyPage><ScheduleAnalysisPage bootstrap={bootstrap} /></LazyPage>
          : bootstrap.page === "schedule_generation" ? <LazyPage><ScheduleGenerationPage bootstrap={bootstrap} /></LazyPage>
          : bootstrap.page === "schedule_combined_review" ? <LazyPage><ScheduleCombinedReviewPage bootstrap={bootstrap} /></LazyPage>
          : bootstrap.page === "schedule_teacher_wishes" ? <LazyPage><ScheduleTeacherWishesPage bootstrap={bootstrap} /></LazyPage>
          : bootstrap.page === "workload" ? <LazyPage><WorkloadPage bootstrap={bootstrap} /></LazyPage>
            : bootstrap.page === "teachers" ? <LazyPage><TeachersPage bootstrap={bootstrap} /></LazyPage>
              : bootstrap.page === "resources" ? <LazyPage><ReferencePage bootstrap={bootstrap} /></LazyPage>
              : bootstrap.page === "excel_imports" ? <LazyPage><ExcelImportPage bootstrap={bootstrap} /></LazyPage>
                : bootstrap.page === "observability" ? <LazyPage><MonitoringPage bootstrap={bootstrap} /></LazyPage>
                  : bootstrap.page === "overview" ? <LazyPage><OverviewPage bootstrap={bootstrap} /></LazyPage>
                    : bootstrap.page === "aggregate_schedule" ? <LazyPage><AggregateSchedulePage bootstrap={bootstrap} /></LazyPage>
                      : bootstrap.page === "accounts" ? <LazyPage><AccountsPage bootstrap={bootstrap} /></LazyPage>
                        : bootstrap.page === "account_credential" ? <LazyPage><AccountCredentialPage bootstrap={bootstrap} /></LazyPage>
                        : bootstrap.page === "notice" ? <LazyPage><NoticePage bootstrap={bootstrap} /></LazyPage>
                          : bootstrap.page === "notice_export" ? <LazyPage><NoticeExportPage bootstrap={bootstrap} /></LazyPage>
                          : bootstrap.page === "holidays" ? <LazyPage><HolidaysPage bootstrap={bootstrap} /></LazyPage>
                            : bootstrap.page === "week_calendar" ? <LazyPage><WeekCalendarPage bootstrap={bootstrap} /></LazyPage>
                              : bootstrap.page === "period_settings" ? <LazyPage><PeriodSettingsPage bootstrap={bootstrap} /></LazyPage>
                                : bootstrap.page === "semesters" ? <LazyPage><SemestersPage bootstrap={bootstrap} /></LazyPage>
                                  : bootstrap.page === "student_group_semesters" ? <LazyPage><StudentGroupSemestersPage bootstrap={bootstrap} /></LazyPage>
                                    : bootstrap.page === "weekday_transfers" ? <LazyPage><WeekdayTransfersPage bootstrap={bootstrap} /></LazyPage>
                                      : bootstrap.page === "lesson_transfers" ? <LazyPage><LessonTransfersPage bootstrap={bootstrap} /></LazyPage>
                                        : bootstrap.page === "room_reservations" ? <LazyPage><RoomReservationsPage bootstrap={bootstrap} /></LazyPage>
                                        : <LazyPage><StudentGroupsPage bootstrap={bootstrap} /></LazyPage>}
      </main>
    </div>
  )
}

function LazyPage({ children }: { children: ReactNode }) {
  return <Suspense fallback={<section className="admin-page-loading" role="status" aria-busy="true"><span className="inline-pending"><span className="button-spinner" aria-hidden="true" />Загружаем раздел</span><div className="admin-page-loading__lines" aria-hidden="true"><i /><i /><i /></div></section>}>{children}</Suspense>
}

function SchedulePage({ bootstrap, navigationPending }: { bootstrap: ScheduleBootstrap; navigationPending: boolean }) {
  const [conflictCheck, setConflictCheck] = useState<{ status: "idle" | "loading" | "ready" | "error"; findings: Record<string, string[]> }>({ status: "idle", findings: {} })
  const [conflictRetry, setConflictRetry] = useState(0)
  const [restoredView] = useState(readScheduleViewSnapshot)
  const [savedPanels] = useState(readSchedulePanelState)
  const [workloadExpanded, setWorkloadExpanded] = useState(savedPanels.workload ?? true)
  const [sectionOpen, setSectionOpen] = useState({
    semester: savedPanels.semester ?? !bootstrap.context.semesterId,
    faculty: savedPanels.faculty ?? !bootstrap.context.facultyId,
    groups: savedPanels.groups ?? !bootstrap.context.groupIds.length
  })
  const [facultyOpen, setFacultyOpen] = useState<Record<string, boolean>>(savedPanels.faculties || {})
  const [day, setDay] = useState(restoredView?.day ?? 1)
  const [selectedEventId, setSelectedEventId] = useState<string | null>(bootstrap.selectedEvent?.id ?? restoredView?.selectedEventId ?? null)
  const [selectedLoadId, setSelectedLoadId] = useState<number | null>(restoredView?.selectedLoadId ?? bootstrap.selectedLoad?.id ?? null)
  const [operationDraft, setOperationDraft] = useState<{ commands: PlannerCommand[]; title: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(bootstrap.feedback.notice || bootstrap.feedback.alert || "")
  const [groupQuery, setGroupQuery] = useState(restoredView?.groupQuery ?? "")
  const [loadQuery, setLoadQuery] = useState(restoredView?.loadQuery ?? "")
  const [gridQuery, setGridQuery] = useState(restoredView?.gridQuery ?? "")
  const [courseFilter, setCourseFilter] = useState(restoredView?.courseFilter ?? "")
  const [pageSize, setPageSize] = useState(restoredView?.pageSize ?? 10)
  const [groupPage, setGroupPage] = useState(restoredView?.groupPage ?? 1)
  const semesterId = bootstrap.context.semesterId
  const [autoLoadGroups, setAutoLoadGroups] = useState(false)
  const bootstrapContextKey = JSON.stringify([semesterId, bootstrap.context.facultyId, bootstrap.context.groupIds, bootstrap.context.period])
  useEffect(() => {
    window.addEventListener("pagehide", persistOpenSchedulePanels)
    window.addEventListener("beforeunload", persistOpenSchedulePanels)
    return () => {
      window.removeEventListener("pagehide", persistOpenSchedulePanels)
      window.removeEventListener("beforeunload", persistOpenSchedulePanels)
    }
  }, [])
  const [contextSelection, setContextSelection] = useState(() => ({
    key: bootstrapContextKey,
    facultyId: bootstrap.context.facultyId,
    groupIds: bootstrap.context.groupIds,
    period: bootstrap.context.period
  }))
  // If browser history or a server refresh changes the selected context, use
  // that response immediately while preserving unrelated view settings.
  const activeContext = contextSelection.key === bootstrapContextKey ? contextSelection : {
    key: bootstrapContextKey,
    facultyId: bootstrap.context.facultyId,
    groupIds: bootstrap.context.groupIds,
    period: bootstrap.context.period
  }
  const facultyId = activeContext.facultyId
  const groupIds = activeContext.groupIds
  const period = activeContext.period
  const updateContextSelection = (update: Partial<typeof activeContext>) => setContextSelection((current) => ({
    ...(current.key === bootstrapContextKey ? current : activeContext),
    ...update,
    key: bootstrapContextKey
  }))
  const [moveEventId, setMoveEventId] = useState<string | null>(null)
  const [selectedEventIds, setSelectedEventIds] = useState<Set<string>>(() => {
    const existingIds = new Set(bootstrap.groups.flatMap((group) => group.events.map((event) => event.id)))
    const restoredIds = restoredView?.selectedEventIds.filter((id) => existingIds.has(id)) || []
    return new Set(restoredIds.length ? restoredIds : bootstrap.selectedEvent ? [bootstrap.selectedEvent.id] : [])
  })
  const selectionAnchor = useRef<{ row: number; col: number } | null>(null)
  const [bulkEditOpen, setBulkEditOpen] = useState(false)
  const [createDraft, setCreateDraft] = useState<{ load: LoadEntry; group: PlannerGroup; slotId: number; week: "odd" | "even" | "both" } | null>(null)
  const [dragState, setDragState] = useState<{ kind: "event" | "load" | "fill"; id: string; copy: boolean; multiple: boolean } | null>(null)
  const [dropTarget, setDropTarget] = useState<{ groupId: number; slotId: number; week: "odd" | "even" | "both"; fill: boolean } | null>(null)
  const [fillSourceId, setFillSourceId] = useState<string | null>(null)
  useLayoutEffect(() => {
    if (!restoredView) return
    window.scrollTo({ left: restoredView.windowX, top: restoredView.windowY, behavior: "auto" })
    for (const position of restoredView.scroll) {
      const element = document.querySelectorAll<HTMLElement>(position.selector).item(position.index)
      element?.scrollTo({ left: position.left, top: position.top, behavior: "auto" })
    }
    try { sessionStorage.removeItem(scheduleViewStorageKey) } catch { /* Storage can be unavailable. */ }
  }, [restoredView])
  const allEvents = useMemo(() => bootstrap.groups.flatMap((group) => group.events), [bootstrap.groups])
  useEffect(() => {
    const semesterId = bootstrap.context.semesterId
    const facultyId = bootstrap.context.facultyId
    if (!semesterId || !facultyId || !bootstrap.groups.length) return
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 30000)
    queueMicrotask(() => { if (!controller.signal.aborted) setConflictCheck({ status: "loading", findings: {} }) })
    const url = new URL(bootstrap.urls.conflicts, window.location.origin)
    url.searchParams.set("semester_id", String(semesterId))
    url.searchParams.set("faculty_id", String(facultyId))
    const labels: Record<string, string> = {
      TEACHER_UNAVAILABLE: "Преподаватель недоступен", TEACHER_CLASH: "Преподаватель занят",
      ROOM_CLASH: "Аудитория занята", ROOM_RESERVED: "Аудитория забронирована",
      GROUP_CLASH: "У группы другое занятие", ROOM_CAPACITY: "Недостаточная вместимость аудитории"
    }
    let active = true
    void fetch(url, { credentials: "same-origin", signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok || response.redirected) throw new Error("analysis")
        const payload: unknown = await response.json()
        if (!payload || typeof payload !== "object" || !Array.isArray((payload as { findings?: unknown }).findings)) throw new Error("analysis")
        const findings: Record<string, string[]> = {}
        for (const item of (payload as { findings: Array<{ code: string; event_ids: number[]; date: string | null }> }).findings) {
          if (!Array.isArray(item.event_ids)) continue
          const message = `${labels[item.code] || "Конфликт расписания"}${item.date ? ` · ${item.date}` : ""}`
          for (const id of item.event_ids) {
            const messages = (findings[String(id)] ||= [])
            if (!messages.includes(message)) messages.push(message)
          }
        }
        if (active) setConflictCheck({ status: "ready", findings })
      })
      .catch(() => { if (active) setConflictCheck({ status: "error", findings: {} }) })
      .finally(() => window.clearTimeout(timeout))
    return () => { active = false; window.clearTimeout(timeout); controller.abort() }
  }, [bootstrap.context.semesterId, bootstrap.context.facultyId, bootstrap.groups, bootstrap.urls.conflicts, conflictRetry])
  const allLoads = useMemo(() => bootstrap.groups.flatMap((group) => group.loads), [bootstrap.groups])
  const weekdayEventCounts = useMemo(() => weekdayNames.slice(1).map((_, index) =>
    allEvents.filter((event) => event.day === index + 1).length
  ), [allEvents])
  const selectedEvent = selectedEventId ? allEvents.find((event) => event.id === selectedEventId) || null : null
  const setSelectedEvent = (event: ScheduleEvent | null) => setSelectedEventId(event?.id ?? null)
  const contextUrl = useCallback((values: { semesterId?: number | null; facultyId?: number | null; groupIds?: number[]; period?: string } = {}) => {
    const nextSemesterId = values.semesterId === undefined ? semesterId : values.semesterId
    const nextFacultyId = values.facultyId === undefined ? facultyId : values.facultyId
    const nextGroupIds = values.groupIds || groupIds
    const nextPeriod = values.period || period
    const url = new URL(bootstrap.urls.schedule, window.location.origin)
    if (nextSemesterId) url.searchParams.set("semester_id", String(nextSemesterId))
    if (nextFacultyId) url.searchParams.set("faculty_id", String(nextFacultyId))
    nextGroupIds.forEach((id) => url.searchParams.append("groups[]", String(id)))
    if (nextGroupIds.length) url.searchParams.set("focus_group", String(nextGroupIds[0]))
    url.searchParams.set("period", nextPeriod)
    return `${url.pathname}${url.search}`
  }, [bootstrap.urls.schedule, facultyId, groupIds, period, semesterId])
  const periodSettingsUrl = useMemo(() => {
    const url = new URL(bootstrap.urls.periodSettings, window.location.origin)
    if (semesterId) url.searchParams.set("semester_id", String(semesterId))
    if (facultyId) url.searchParams.set("faculty_id", String(facultyId))
    if (groupIds.length === 1) url.searchParams.set("group_id", String(groupIds[0]))
    groupIds.forEach((id) => url.searchParams.append("groups[]", String(id)))
    return `${url.pathname}${url.search}`
  }, [bootstrap.urls.periodSettings, facultyId, groupIds, semesterId])

  useEffect(() => {
    if (!autoLoadGroups || groupIds.length === 0) return
    const timer = window.setTimeout(() => {
      navigateAdmin(contextUrl({ groupIds }))
    }, 700)
    return () => window.clearTimeout(timer)
  }, [autoLoadGroups, contextUrl, groupIds])

  const stageCreate = (load: LoadEntry, group: PlannerGroup, slotId: number, targetWeek: "odd" | "even" | "both" = "both") => {
    if (!bootstrap.permissions.canCreateLessons) {
      setFeedback("Недостаточно прав для изменения расписания.")
      return
    }
    if (group.load_failed || group.grid_failed) {
      setFeedback("Обновите данные группы перед планированием.")
      return
    }
    if (load.group_id !== group.id) {
      const compatible = group.loads.find((item) => item.subject_id === load.subject_id && item.activity_type_id === load.activity_type_id && item.department_id === load.department_id && item.hours_per_event === load.hours_per_event && load.teacher_ids.every((id) => item.teacher_ids.includes(id)) && load.room_ids.every((id) => item.room_ids.includes(id)))
      if (!compatible) {
        setFeedback("В выбранной группе нет соответствующей нагрузки с такими назначениями.")
        return
      }
      load = compatible
    }
    const week = bootstrap.catalog.weeks.find((option) => option.code === (period === "semester" ? targetWeek : period)) || bootstrap.catalog.weeks.find((option) => option.code === "both") || bootstrap.catalog.weeks[0]
    if (!week) {
      setFeedback("Не удалось загрузить типы учебных недель. Обновите страницу.")
      return
    }
    setCreateDraft({ load, group, slotId, week: (week.code === "odd" || week.code === "even" ? week.code : "both") })
    setOperationDraft(null)
    setSelectedLoadId(load.id)
    setSelectedEvent(null)
    setFeedback("")
  }

  const stageEventDrop = (source: ScheduleEvent, targetGroup: PlannerGroup, slotId: number, copy: boolean) => {
    if (!bootstrap.permissions.canCreateLessons) return
    if (source.specific_date) {
      setFeedback("Занятие на конкретную дату изменяется в разделе «Переносы».")
      return
    }
    if (source.group_id === targetGroup.id && source.time_slot_id === slotId) return

    const occupants = targetGroup.events.filter((event) => event.day === day && event.time_slot_id === slotId && event.status !== "cancelled" && event.id !== source.id && (!source.subgroup || !event.subgroup || event.subgroup === source.subgroup))
    if (copy) {
      if (occupants.length > 0) {
        setFeedback("Ячейка занята. Копирование не выполнено.")
        return
      }
      const load = matchingLoad(source, targetGroup, allLoads.find((item) => item.id === source.load_requirement_id))
      if (!load || availableHours(load, source.subgroup) < eventCost(source, load)) {
        setFeedback("В группе нет соответствующей нагрузки, назначений или оставшихся часов.")
        return
      }
      setOperationDraft({
        title: `Скопировать «${source.subject}» в ${formatGroupLabel(targetGroup.label, targetGroup.course, targetGroup.funding_basis)}`,
        commands: [{ operation: "create", attributes: eventAttributes({
          ...source, day, slotId, loadId: load.id, teacherIds: source.teacher_ids,
          roomIds: source.room_ids, roomId: source.room_id
        }) }]
      })
      setSelectedEvent(source)
      setFeedback("")
      return
    }

    if (occupants.length > 1) {
      setFeedback("В ячейке несколько занятий. Выберите конкретное занятие через панель справа.")
      return
    }
    const occupant = occupants[0]
    const commands: PlannerCommand[] = []
    if (source.group_id === targetGroup.id) {
      if (occupant) commands.push({ operation: "update", id: occupant.id, attributes: { status: "cancelled" } })
      commands.push({ operation: "update", id: source.id, attributes: { day_of_week: day, time_slot_id: slotId } })
      if (occupant) commands.push({ operation: "update", id: occupant.id, attributes: { day_of_week: source.day, time_slot_id: source.time_slot_id, status: occupant.status } })
    } else {
      const sourceLoad = allLoads.find((item) => item.id === source.load_requirement_id)
      const targetLoad = matchingLoad(source, targetGroup, sourceLoad)
      const occupantGroup = bootstrap.groups.find((group) => group.id === source.group_id)
      const reverseLoad = occupant && occupantGroup ? matchingLoad(occupant, occupantGroup, allLoads.find((item) => item.id === occupant.load_requirement_id)) : null
      if (!targetLoad || (occupant && !reverseLoad)) {
        setFeedback("Перемещение невозможно: в целевой группе нет соответствующей нагрузки и назначений.")
        return
      }
      commands.push({ operation: "delete", id: source.id })
      if (occupant) commands.push({ operation: "delete", id: occupant.id })
      commands.push({ operation: "create", attributes: eventAttributes({
        ...source, day, slotId, loadId: targetLoad.id, teacherIds: source.teacher_ids,
        roomIds: source.room_ids, roomId: source.room_id
      }) })
      if (occupant && reverseLoad) commands.push({ operation: "create", attributes: eventAttributes({
        ...occupant, day: source.day, slotId: source.time_slot_id, loadId: reverseLoad.id,
        teacherIds: occupant.teacher_ids, roomIds: occupant.room_ids, roomId: occupant.room_id
      }) })
    }
    setMoveEventId(null)
    setOperationDraft({ commands, title: `Перенести «${source.subject}» в ${formatGroupLabel(targetGroup.label, targetGroup.course, targetGroup.funding_basis)}` })
    setSelectedEvent(source)
    setFeedback("")
  }

  const submitCommands = async (commands: PlannerCommand[], successMessage: string) => {
    if (saving) return
    persistOpenSchedulePanels()
    setSaving(true)
    setFeedback("Сохраняем изменения…")
    try {
      const response = await fetch(bootstrap.urls.planner, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken()
        },
        body: JSON.stringify({ commands })
      })
      let result: { message?: string } = {}
      try {
        result = await response.json() as { message?: string }
      } catch {
        // A non-JSON response is still shown as a safe generic mutation error.
      }
      if (!response.ok) throw new Error(result.message || "Изменения не сохранены.")
      setFeedback(result.message || successMessage)
      saveScheduleViewSnapshot({
        href: `${window.location.pathname}${window.location.search}`,
        day, groupQuery, loadQuery, gridQuery, courseFilter, pageSize, groupPage,
        selectedEventId: selectedEvent?.id ?? null,
        selectedLoadId,
        selectedEventIds: [...selectedEventIds]
      })
      await new Promise<void>((resolve) => {
        window.dispatchEvent(new CustomEvent("admin:navigate", {
          detail: { href: window.location.href, scroll: "current", refresh: true, preserveFocus: true, onComplete: resolve }
        }))
      })
    } catch (error) {
      setFeedback(error instanceof Error && error.message === "Failed to fetch"
        ? "Не удалось подтвердить сохранение. Обновите расписание перед повтором."
        : error instanceof Error ? error.message : "Изменения не сохранены.")
    } finally {
      setSaving(false)
    }
  }

  const handleMoveTarget = (group: PlannerGroup, slotId: number) => {
    if (!moveEventId) return false
    const source = allEvents.find((item) => item.id === moveEventId)
    setMoveEventId(null)
    if (source) stageEventDrop(source, group, slotId, false)
    return true
  }

  const selectedEventGroup = selectedEvent ? bootstrap.groups.find((group) => group.id === selectedEvent.group_id) : null
  const selectedEventLoad = selectedEvent ? selectedEventGroup?.loads.find((load) => load.id === selectedEvent.load_requirement_id) : null
  const filteredGroups = bootstrap.catalog.groups.filter((group) => formatGroupLabel(group.label, group.course, group.funding_basis).toLocaleLowerCase().includes(groupQuery.trim().toLocaleLowerCase()))
  const filteredLoads = bootstrap.groups.flatMap((group) => group.loads.map((load) => ({ group, load }))).filter(({ group, load }) => `${formatGroupLabel(group.label, group.course, group.funding_basis)} ${load.subject} ${load.activity}`.toLocaleLowerCase().includes(loadQuery.trim().toLocaleLowerCase()))
  const gridGroups = bootstrap.groups.filter((group) =>
    (!courseFilter || String(group.course) === courseFilter) &&
    formatGroupLabel(group.label, group.course, group.funding_basis).toLocaleLowerCase().includes(gridQuery.trim().toLocaleLowerCase())
  )
  const pageCount = Math.max(1, Math.ceil(gridGroups.length / pageSize))
  const currentPage = Math.min(groupPage, pageCount)
  const visibleGroups = gridGroups.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const selectedEvents = useMemo(() => allEvents.filter((event) => selectedEventIds.has(event.id)), [allEvents, selectedEventIds])

  const weekAt = (event: DragEvent<HTMLTableCellElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - bounds.left) / Math.max(bounds.width, 1)
    return ratio < 0.3 ? "odd" : ratio > 0.7 ? "even" : "both"
  }
  const handleDragStart = (event: DragEvent<HTMLElement>, kind: "event" | "load" | "fill", id: string | number) => {
    const itemId = String(id)
    const multiple = kind === "event" && selectedEventIds.has(itemId) && selectedEventIds.size > 1
    const copy = kind === "event" && (event.ctrlKey || event.metaKey)
    if (kind === "event" && !selectedEventIds.has(itemId)) setSelectedEventIds(new Set([itemId]))
    setDragState({ kind, id: itemId, copy, multiple })
    event.dataTransfer.effectAllowed = kind === "event" ? (copy ? "copy" : "copyMove") : "copy"
    event.dataTransfer.setData(`application/x-schedule-${kind}`, itemId)
    if (multiple) event.dataTransfer.setData("application/x-schedule-selected", JSON.stringify([...selectedEventIds]))
    event.dataTransfer.setData("text/plain", itemId)
  }
  const handleDragEnd = () => { setDragState(null); setDropTarget(null) }
  const handleDragOver = (event: DragEvent<HTMLTableCellElement>, group: PlannerGroup, slotId: number) => {
    const types = Array.from(event.dataTransfer.types)
    const kind = (dragState?.kind || (["application/x-schedule-event", "application/x-schedule-load", "application/x-schedule-fill"].find((type) => types.includes(type))?.replace("application/x-schedule-", ""))) as "event" | "load" | "fill" | undefined
    if (!kind || (kind === "event" && (dragState?.multiple || selectedEventIds.size > 1 && selectedEventIds.has(dragState?.id || "")))) return
    event.preventDefault()
    const week = kind === "load" ? weekAt(event) : "both"
    setDropTarget({ groupId: group.id, slotId, week, fill: kind === "fill" })
    event.dataTransfer.dropEffect = kind === "event" ? (dragState?.copy || event.ctrlKey || event.metaKey ? "copy" : "move") : "copy"
  }
  const mergeCopies = (commands: PlannerCommand[], source: ScheduleEvent) => {
    if (!/лек|lecture/i.test(source.activity) || !source.teacher_ids.length || !source.room_ids.length) return commands
    const bySlot = new Map<number, PlannerCommand[]>()
    commands.forEach((command) => {
      const slotId = Number(command.attributes?.time_slot_id)
      const bucket = bySlot.get(slotId) || []
      bucket.push(command)
      bySlot.set(slotId, bucket)
    })
    return [...bySlot.entries()].flatMap(([slotId, copies]) => {
      const requirementIds = copies.map((command) => Number(command.attributes?.load_requirement_id)).filter((id) => id > 0)
      if (slotId === source.time_slot_id && day === source.day) return [{ operation: "extend" as const, id: source.id, attributes: { load_requirement_ids: requirementIds } }]
      if (copies.length === 1) return copies
      const attributes = copies[0].attributes || {}
      const slot = bootstrap.catalog.slots.find((item) => item.id === slotId)
      return [{ operation: "stream" as const, attributes: { ...attributes, call_number: slot?.call_number, week_type_code: source.week, week_type_recommendation: source.week, load_requirement_ids: requirementIds } }]
    })
  }
  const rangeTargets = (source: ScheduleEvent, targetGroup: PlannerGroup, targetSlotId: number) => {
    const rowFrom = visibleGroups.findIndex((group) => group.id === source.group_id)
    const rowTo = visibleGroups.findIndex((group) => group.id === targetGroup.id)
    const colFrom = bootstrap.catalog.slots.findIndex((slot) => slot.id === source.time_slot_id)
    const colTo = bootstrap.catalog.slots.findIndex((slot) => slot.id === targetSlotId)
    if ([rowFrom, rowTo, colFrom, colTo].some((value) => value < 0)) return []
    return visibleGroups.flatMap((group, row) => bootstrap.catalog.slots.flatMap((slot, col) =>
      row >= Math.min(rowFrom, rowTo) && row <= Math.max(rowFrom, rowTo) && col >= Math.min(colFrom, colTo) && col <= Math.max(colFrom, colTo)
        ? [{ group, slotId: slot.id }]
        : []
    ))
  }
  const stageFill = (source: ScheduleEvent, targetGroup: PlannerGroup, targetSlotId: number) => {
    if (!bootstrap.permissions.canCreateLessons) return
    if (source.specific_date) { setFeedback("Занятие на конкретную дату изменяется в разделе «Переносы»."); return }
    const commands: PlannerCommand[] = []
    const remaining = new Map<number, number>()
    let skipped = 0
    for (const target of rangeTargets(source, targetGroup, targetSlotId)) {
      if (target.group.id === source.group_id && target.slotId === source.time_slot_id) continue
      const sourceLoad = allLoads.find((load) => load.id === source.load_requirement_id)
      const load = matchingLoad(source, target.group, sourceLoad)
      const cost = load ? eventCost(source, load) : 0
      const occupied = target.group.events.some((item) => item.day === day && item.time_slot_id === target.slotId && item.status !== "cancelled" && (source.week === "both" || item.week === "both" || item.week === source.week) && (!source.subgroup || !item.subgroup || item.subgroup === source.subgroup))
      const hoursLeft = load ? (remaining.get(load.id) ?? availableHours(load, source.subgroup)) : 0
      if (!load || occupied || hoursLeft < cost) { skipped++; continue }
      commands.push({ operation: "create", attributes: eventAttributes({ ...source, day, slotId: target.slotId, loadId: load.id, teacherIds: source.teacher_ids, roomIds: source.room_ids, roomId: source.room_id }) })
      remaining.set(load.id, hoursLeft - cost)
    }
    if (!commands.length) { setFeedback(`Нет подходящих ячеек. Пропущено: ${skipped}.`); return }
    const merged = mergeCopies(commands, source)
    setOperationDraft({ commands: merged, title: `Заполнить диапазон: ${commands.length} занятий` })
    setSelectedEvent(source)
    setFeedback(`Подходящих ячеек: ${commands.length}. Пропущено: ${skipped}.`)
  }
  const handleDrop = (event: DragEvent<HTMLTableCellElement>, group: PlannerGroup, slotId: number) => {
    event.preventDefault()
    const fillId = event.dataTransfer.getData("application/x-schedule-fill")
    if (fillId) {
      const source = allEvents.find((item) => item.id === fillId)
      if (source) stageFill(source, group, slotId)
      handleDragEnd()
      setFillSourceId(null)
      return
    }
    const eventId = event.dataTransfer.getData("application/x-schedule-event")
    const loadId = Number(event.dataTransfer.getData("application/x-schedule-load"))
    if (eventId) {
      const source = allEvents.find((item) => item.id === eventId)
      if (source && !dragState?.multiple) stageEventDrop(source, group, slotId, dragState?.copy || event.ctrlKey || event.metaKey)
    } else if (loadId) {
      const load = allLoads.find((item) => item.id === loadId)
      if (load) {
        event.currentTarget.querySelector<HTMLButtonElement>(".empty-cell")?.focus({ preventScroll: true })
        stageCreate(load, group, slotId, weekAt(event))
      }
    }
    handleDragEnd()
  }
  const handleEventSelection = (event: MouseEvent<HTMLButtonElement>, selected: ScheduleEvent, row: number, col: number) => {
    const id = selected.id
    if (event.shiftKey && selectionAnchor.current) {
      const next = new Set(selectedEventIds)
      const { row: anchorRow, col: anchorCol } = selectionAnchor.current
      visibleGroups.forEach((group, groupRow) => {
        bootstrap.catalog.slots.forEach((slot, slotCol) => {
          if (groupRow < Math.min(anchorRow, row) || groupRow > Math.max(anchorRow, row) || slotCol < Math.min(anchorCol, col) || slotCol > Math.max(anchorCol, col)) return
          group.events.filter((item) => item.day === day && item.time_slot_id === slot.id).forEach((item) => next.add(item.id))
        })
      })
      setSelectedEventIds(next)
    } else if (event.ctrlKey || event.metaKey) {
      setSelectedEventIds((current) => {
        const next = new Set(current)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
    } else if (selectedEventIds.has(id) && selectedEventIds.size > 1) {
      setSelectedEvent(selected)
      setBulkEditOpen(true)
      return
    } else {
      setSelectedEventIds(new Set([id]))
    }
    selectionAnchor.current = { row, col }
    setSelectedEvent(selected)
    setSelectedLoadId(null)
    setOperationDraft(null)
    setEditing(false)
    setMoveEventId(null)
  }
  const stageDeleteSelection = () => {
    if (!bootstrap.permissions.canCreateLessons) return
    stageDeleteEvents(selectedEvents)
  }
  const stageDeleteEvents = (events: ScheduleEvent[]) => {
    if (!events.length) { setFeedback("Выберите занятия для удаления."); return }
    setOperationDraft({ commands: events.map((item) => ({ operation: "delete", id: item.id })), title: `Удалить занятия: ${events.length}` })
    setSelectedEvent(events[0])
    setFeedback("")
  }
  const handleTrashOver = (event: DragEvent<HTMLButtonElement>) => {
    if (dragState?.kind !== "event") return
    event.preventDefault()
    event.dataTransfer.dropEffect = "move"
  }
  const handleTrashDrop = (event: DragEvent<HTMLButtonElement>) => {
    if (dragState?.kind !== "event") return
    event.preventDefault()
    const ids = event.dataTransfer.getData("application/x-schedule-selected")
    let selectedIds = new Set([event.dataTransfer.getData("application/x-schedule-event")])
    if (ids) {
      try { selectedIds = new Set<string>(JSON.parse(ids) as string[]) } catch { setFeedback("Не удалось прочитать выбранные занятия."); handleDragEnd(); return }
    }
    stageDeleteEvents(allEvents.filter((item) => selectedIds.has(item.id)))
    handleDragEnd()
  }
  const handlePlannerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (event.key === "Delete" && !target.closest("input, textarea, select, [contenteditable=true]") && selectedEventIds.size) {
      event.preventDefault()
      stageDeleteSelection()
    } else if (event.key === "Escape" && !bulkEditOpen) {
      setSelectedEventIds(new Set())
      selectionAnchor.current = null
      setSelectedEvent(null)
      setOperationDraft(null)
      setFillSourceId(null)
      setFeedback("")
    }
  }

  return (
    <div className="schedule-page" aria-busy={saving || navigationPending} onKeyDown={handlePlannerKeyDown}>
      <header className="page-header">
        <div className="page-header__identity">
          <span className="admin-page-heading__mark" aria-hidden="true"><AdminNavIcon itemKey="schedule" size={24} /></span>
          <h1>Составление расписания</h1>
        </div>
      </header>

      {bootstrap.feedback.notice && <p className="feedback feedback-success" role="status">{bootstrap.feedback.notice}</p>}
      {bootstrap.feedback.alert && <p className="feedback feedback-error" role="alert">{bootstrap.feedback.alert}</p>}
      {moveEventId && selectedEvent && <div className="move-mode" role="status"><ArrowLeftRight size={17} aria-hidden="true" /><span>Выберите ячейку для переноса: <strong>{selectedEvent.subject}</strong></span><button type="button" onClick={() => setMoveEventId(null)}>Отмена</button></div>}

      <form className="context-form" action={bootstrap.urls.schedule} method="get">
        <input type="hidden" name="semester_id" value={semesterId || ""} />
        <input type="hidden" name="faculty_id" value={facultyId || ""} />
        <input type="hidden" name="focus_group" value={groupIds[0] || ""} />
        <section className="context-sections" aria-label="Учебный контекст">
          <SemesterSection bootstrap={bootstrap} selectedId={semesterId} open={sectionOpen.semester} onToggle={(open) => {
            setSectionOpen((current) => ({ ...current, semester: open }))
            saveSchedulePanelState({ semester: open })
          }} onSelect={(id) => {
            updateContextSelection({ facultyId: null, groupIds: [], period: "semester" })
            navigateAdmin(contextUrl({ semesterId: id, facultyId: null, groupIds: [], period: "semester" }))
          }} />
          <FacultyContextSection bootstrap={bootstrap} selectedId={facultyId} open={sectionOpen.faculty} onToggle={(open) => {
            setSectionOpen((current) => ({ ...current, faculty: open }))
            saveSchedulePanelState({ faculty: open })
          }} onSelect={(id) => {
            updateContextSelection({ facultyId: id, groupIds: [], period: "semester" })
            navigateAdmin(contextUrl({ facultyId: id, groupIds: [], period: "semester" }))
          }} />
          <GroupSection
            bootstrap={bootstrap}
            open={sectionOpen.groups}
            onToggleSection={(open) => {
              setSectionOpen((current) => ({ ...current, groups: open }))
              saveSchedulePanelState({ groups: open })
            }}
            facultyOpen={facultyOpen}
            onToggleFaculty={(id, open) => {
              setFacultyOpen((current) => {
                const next = { ...current, [String(id)]: open }
                saveSchedulePanelState({ faculties: next })
                return next
              })
            }}
            query={groupQuery}
            setQuery={setGroupQuery}
            selectedFacultyId={facultyId}
            selectedGroupIds={groupIds}
            selectedGroupLabels={bootstrap.groups.filter((group) => groupIds.includes(group.id)).map((group) => formatGroupLabel(group.label, group.course, group.funding_basis))}
            onToggleGroup={(id) => {
              const current = groupIds
              const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
              updateContextSelection({ groupIds: next })
              setAutoLoadGroups(next.length > 0)
            }}
            disabled={false}
            filteredGroups={filteredGroups}
          />
        </section>
        <div className="context-submit-row">
          <label className="period-control"><span>Период</span><select name="period" value={period} onChange={(event) => {
            const nextPeriod = event.target.value
            updateContextSelection({ period: nextPeriod })
            navigateAdmin(contextUrl({ period: nextPeriod }))
          }}>{bootstrap.catalog.periods.map((option) => <option key={option.kind} value={option.kind} disabled={!option.available}>{option.label}{option.range ? ` · ${option.range}` : ""}</option>)}</select></label>
          {groupIds.length > 0 && bootstrap.catalog.periods.some((option) => option.kind !== "semester" && !option.available) && <a className="button button-secondary" href={periodSettingsUrl}>Настроить даты периодов</a>}
          <span className="context-selection-summary">
            {groupIds.length
              ? `${groupIds.length} ${pluralize(groupIds.length, "группа", "группы", "групп")} выбрано`
              : "Выберите группы для просмотра расписания"}
          </span>
          {navigationPending && <span className="inline-pending" role="status"><span className="button-spinner" aria-hidden="true" />Загружаем данные</span>}
        </div>
      </form>

      {bootstrap.permissions.canPublishSchedule && !bootstrap.permissions.canCreateLessons && <p className="workload-muted" role="status">Доступен просмотр расписания и публикация черновиков только в назначенной области.</p>}
      {bootstrap.state.catalogFailed || bootstrap.state.groupsFailed ? (
        <section className="state-panel state-error" role="alert">
          <Activity size={20} aria-hidden="true" />
          <div><h2>Не удалось загрузить расписание</h2><p>Проверьте подключение и попробуйте ещё раз.</p></div>
          <a className="button button-secondary" href={window.location.href}>Повторить</a>
        </section>
      ) : groupIds.length ? (
        <section className="planner-workbench" aria-label="Планировщик расписания">
          <LoadPanel bootstrap={bootstrap} query={loadQuery} setQuery={setLoadQuery} items={filteredLoads} onDragStart={handleDragStart} onChoose={setSelectedLoadId} selectedId={selectedLoadId} expanded={workloadExpanded} onExpandedChange={(expanded) => {
            setWorkloadExpanded(expanded)
            saveSchedulePanelState({ workload: expanded })
          }} />

          <section className="timetable-panel" aria-label="Таблица расписания">
            <div className="weekday-tabs" role="group" aria-label="День недели">
              {weekdayShort.slice(1).map((label, index) => (
                <button key={label} className={`weekday-tab${day === index + 1 ? " is-active" : ""}`} type="button" aria-label={`${weekdayNames[index + 1]}, ${weekdayEventCounts[index]} ${pluralize(weekdayEventCounts[index], "занятие", "занятия", "занятий")}`} aria-pressed={day === index + 1} onClick={() => { setDay(index + 1); setOperationDraft(null); setSelectedEventIds(new Set()); selectionAnchor.current = null; setSelectedEvent(null) }}>
                  <span className="weekday-tab__copy"><strong>{weekdayNames[index + 1]}</strong><small>{weekdayEventCounts[index]} {pluralize(weekdayEventCounts[index], "занятие", "занятия", "занятий")}</small></span>
                </button>
              ))}
            </div>
            <div className="table-toolbar">
              <h2>{weekdayNames[day]}</h2>
              <div className="table-toolbar__actions">
                {!workloadExpanded && <button className="button button-secondary schedule-load-expand" type="button" aria-controls="schedule-load-content" aria-expanded="false" onClick={() => {
                  setWorkloadExpanded(true)
                  saveSchedulePanelState({ workload: true })
                }}><PanelLeftOpen size={16} aria-hidden="true" />Развернуть нагрузку</button>}
                <span>Ctrl/⌘ + перетаскивание — копия · Shift + клик — диапазон · Delete — удалить</span>
              </div>
            </div>
            {selectedEventIds.size > 0 && <div className="schedule-selection-actions" role="status" aria-live="polite">
              <span>Выбрано занятий: {selectedEventIds.size}</span>
              <button type="button" className="button button-primary" onClick={() => setBulkEditOpen(true)} disabled={!bootstrap.permissions.canCreateLessons}><Pencil size={15} aria-hidden="true" />Редактировать выбранные</button>
              <button type="button" className="button button-danger" onClick={stageDeleteSelection} disabled={!bootstrap.permissions.canCreateLessons}><Trash2 size={15} aria-hidden="true" />Удалить выбранные</button>
              <button type="button" className="button button-tertiary" onClick={() => { setSelectedEventIds(new Set()); selectionAnchor.current = null }}><X size={15} aria-hidden="true" />Снять выделение</button>
            </div>}
            {fillSourceId && <p className="schedule-fill-mode" role="status">Выберите ячейку в противоположном углу диапазона для заполнения. <button type="button" onClick={() => setFillSourceId(null)}>Отмена</button></p>}
            {conflictCheck.status === "loading" && <p role="status">Проверяем конфликты расписания…</p>}
            {conflictCheck.status === "error" && <p className="feedback feedback-error" role="status">Не удалось проверить конфликты. <button type="button" className="button button-tertiary" onClick={() => setConflictRetry((value) => value + 1)}>Повторить</button></p>}
            {conflictCheck.status === "ready" && allEvents.some((event) => conflictCheck.findings[event.id]?.length) && <p className="feedback feedback-error" role="status">В расписании есть конфликты. Причины указаны в занятиях.</p>}
            {conflictCheck.status === "ready" && !allEvents.some((event) => conflictCheck.findings[event.id]?.length) && <p role="status">В проверенной части выбранных групп конфликтов не найдено.</p>}
            <div className="grid-filters">
              <label className="search-field"><Search size={15} aria-hidden="true" /><span className="visually-hidden">Поиск выбранной группы</span><input type="search" value={gridQuery} onChange={(event) => { setGridQuery(event.target.value); setGroupPage(1) }} placeholder="Найти группу в сетке" /></label>
              <label><span className="visually-hidden">Фильтр по курсу</span><select value={courseFilter} onChange={(event) => { setCourseFilter(event.target.value); setGroupPage(1) }}><option value="">Все курсы</option>{[...new Set(bootstrap.groups.map((group) => group.course).filter((course) => course > 0))].sort((a, b) => a - b).map((course) => <option key={course} value={course}>{course} курс</option>)}</select></label>
              <label><span className="visually-hidden">Групп на странице</span><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setGroupPage(1) }}><option value={10}>10 групп</option><option value={20}>20 групп</option><option value={50}>Все группы</option></select></label>
              <span className="grid-count">{gridGroups.length} из {bootstrap.groups.length}</span>
            </div>
            <div className="table-scroll" role="region" aria-label="Сетка расписания: строки — группы, столбцы — время" tabIndex={0}>
              <table className="schedule-table">
                <caption className="visually-hidden">Расписание на {weekdayNames[day].toLocaleLowerCase()}</caption>
                <thead><tr><th scope="col">Группа</th>{bootstrap.catalog.slots.map((slot) => <th key={slot.id} scope="col"><strong>{slot.call_number} пара</strong><span>{slot.label}</span></th>)}</tr></thead>
                <tbody>
                  {visibleGroups.map((group) => (
                    <tr key={group.id}>
                      <th scope="row"><span>{formatGroupLabel(group.label, group.course, group.funding_basis)}</span></th>
                      {group.grid_failed ? <td className="grid-failure" colSpan={bootstrap.catalog.slots.length} role="cell">Не удалось загрузить сетку этой группы. Проверьте соединение и обновите расписание.</td> : bootstrap.catalog.slots.map((slot) => {
                        const events = group.events.filter((item) => item.day === day && item.time_slot_id === slot.id)
                        return (
                          <td key={slot.id} data-row={visibleGroups.findIndex((item) => item.id === group.id)} data-col={bootstrap.catalog.slots.findIndex((item) => item.id === slot.id)} data-group={group.id} data-slot={slot.id} className={`schedule-cell${events.length ? " has-events" : ""}${events.some((item) => selectedEventIds.has(item.id)) ? " has-selected-event" : ""}${dropTarget?.groupId === group.id && dropTarget.slotId === slot.id ? dropTarget.fill ? " is-fill-target" : ` is-drop-${dropTarget.week}` : ""}`} onDragOver={(event) => handleDragOver(event, group, slot.id)} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null) }} onDrop={(event) => handleDrop(event, group, slot.id)}>
                            {events.length ? events.map((item) => (
                              <article className={`lesson-stack${selectedEventIds.has(item.id) ? " is-selected" : ""}`} key={item.id} data-event-id={item.id}>
                              <button className={`lesson-tile${selectedEventIds.has(item.id) ? " is-selected" : ""}${item.status === "cancelled" ? " is-cancelled" : ""}${conflictCheck.findings[item.id]?.length ? " has-conflict" : ""}`} type="button" draggable={bootstrap.permissions.canCreateLessons && item.status !== "cancelled"} onDragStart={(event) => handleDragStart(event, "event", item.id)} onDragEnd={handleDragEnd} onClick={(event) => handleEventSelection(event, item, visibleGroups.findIndex((row) => row.id === group.id), bootstrap.catalog.slots.findIndex((column) => column.id === slot.id))} aria-pressed={selectedEventIds.has(item.id)}>
                                  <strong>{item.subject}</strong>
                                  {item.status === "cancelled" && <small>Отменено</small>}
                                  <span>{item.activity || "Занятие"}{item.subgroup ? ` · п/гр. ${item.subgroup}` : ""}</span>
                                  <small>{item.teachers || "Преподаватель не назначен"}</small>
                                  <small>{[item.room, ...item.additional_rooms].filter(Boolean).join(" · ")}</small>
                                  {conflictCheck.findings[item.id]?.map((message) => <small className="lesson-conflict" key={message}>⚠ {message}</small>)}
                                  <em>{weekLabel(item.week)}</em>
                                </button>
                                {bootstrap.permissions.canCreateLessons && item.status !== "cancelled" && <button className={`lesson-fill-handle${fillSourceId === item.id ? " is-active" : ""}`} type="button" draggable onClick={() => setFillSourceId((current) => current === item.id ? null : item.id)} onDragStart={(event) => handleDragStart(event, "fill", item.id)} onDragEnd={handleDragEnd} aria-label={`Заполнить диапазон занятием ${item.subject}`} title="Заполнить диапазон"><Copy size={14} aria-hidden="true" /></button>}
                              </article>
                            )) : (
                              <button className={`empty-cell${selectedLoadId ? " is-ready" : ""}`} type="button" aria-label={`${formatGroupLabel(group.label, group.course, group.funding_basis)}, ${slot.call_number} пара, свободная ячейка`} onClick={() => {
                                if (fillSourceId) {
                                  const source = allEvents.find((item) => item.id === fillSourceId)
                                  if (source) stageFill(source, group, slot.id)
                                  setFillSourceId(null)
                                  return
                                }
                                if (handleMoveTarget(group, slot.id)) return
                                const load = group.loads.find((item) => item.id === selectedLoadId) || group.loads.find((item) => !item.complete)
                                if (load) stageCreate(load, group, slot.id)
                                else setFeedback("Сначала выберите незаполненную нагрузку слева.")
                              }}>
                                {selectedLoadId ? <Plus size={16} aria-hidden="true" /> : <span aria-hidden="true">—</span>}
                              </button>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-pagination" aria-label="Страницы групп">
              <span>{gridGroups.length ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, gridGroups.length)} из ${gridGroups.length}` : "Группы не найдены"}</span>
              <div><button type="button" onClick={() => setGroupPage((page) => Math.max(1, page - 1))} disabled={currentPage <= 1} aria-label="Предыдущие группы"><ChevronLeft size={16} aria-hidden="true" /></button><span>Страница {currentPage} / {pageCount}</span><button type="button" onClick={() => setGroupPage((page) => Math.min(pageCount, page + 1))} disabled={currentPage >= pageCount} aria-label="Следующие группы"><ChevronRight size={16} aria-hidden="true" /></button></div>
            </div>
            <div className="table-legend"><span><i className="legend-mark legend-lecture" />Лекция</span><span><i className="legend-mark legend-practice" />Практика</span><span><i className="legend-mark legend-empty" />Свободная ячейка</span></div>
            <button className="schedule-trash-target" type="button" hidden={dragState?.kind !== "event"} onDragOver={handleTrashOver} onDrop={handleTrashDrop}>Перетащите сюда, чтобы удалить {dragState?.multiple ? "выбранные занятия" : "занятие"}</button>
          </section>
      {bulkEditOpen && <BulkEditDialog events={selectedEvents} bootstrap={bootstrap} saving={saving} onClose={() => setBulkEditOpen(false)} onStage={(commands) => {
        setOperationDraft({ commands, title: `Изменить занятия: ${commands.length}` })
        setBulkEditOpen(false)
        setFeedback("")
      }} />}

      {createDraft && <CreateEventDialog key={createDraft.load.id + "-" + createDraft.group.id + "-" + createDraft.slotId + "-" + period} bootstrap={bootstrap} draft={createDraft} day={day} period={period} events={allEvents} saving={saving} onClose={() => setCreateDraft(null)} onStage={(commands, title) => {
        setCreateDraft(null)
        setOperationDraft({ commands, title })
        setFeedback("")
      }} />}

          <Inspector
            bootstrap={bootstrap}
            selectedEvent={selectedEvent}
            selectedEventGroup={selectedEventGroup ?? null}
            selectedEventLoad={selectedEventLoad ?? null}
            selectedLoad={allLoads.find((load) => load.id === selectedLoadId) || null}
            operationDraft={operationDraft}
            editing={editing}
            saving={saving}
            feedback={feedback}
            onMove={() => { setMoveEventId(selectedEvent?.id || null); setFeedback("Выберите пустую ячейку, чтобы перенести занятие.") }}
            onEdit={() => { setOperationDraft(null); setEditing(true) }}
            onCancelEdit={() => setEditing(false)}
            onSubmitCommands={submitCommands}
            onSaveDraft={() => operationDraft && submitCommands(operationDraft.commands, "Изменения сохранены.")}
            onDiscardDraft={() => setOperationDraft(null)}
            onDelete={() => selectedEvent && setOperationDraft({ title: `Отменить занятие «${selectedEvent.subject}»`, commands: [{ operation: "update", id: selectedEvent.id, attributes: { status: "cancelled" } }] })}
            onRestore={() => selectedEvent && setOperationDraft({ title: `Вернуть занятие «${selectedEvent.subject}»`, commands: [{ operation: "update", id: selectedEvent.id, attributes: { status: "scheduled" } }] })}
            onClose={() => { setSelectedEvent(null); setSelectedLoadId(null); setEditing(false); setOperationDraft(null) }}
          />
        </section>
      ) : !sectionOpen.groups ? (
        <section className="planner-empty-state" aria-labelledby="planner-empty-title">
          <span className="planner-empty-state__icon"><CalendarRange size={23} aria-hidden="true" /></span>
          <div><h2 id="planner-empty-title">Группы не выбраны</h2><p>Выберите факультет и группы, чтобы открыть сетку расписания.</p></div>
          <button type="button" className="button button-primary" onClick={() => {
            setSectionOpen((current) => ({ ...current, groups: true }))
            saveSchedulePanelState({ groups: true })
            window.requestAnimationFrame(() => document.querySelector<HTMLElement>("#group-context > summary")?.focus())
          }}><Users size={17} aria-hidden="true" />Выбрать группы</button>
        </section>
      ) : null}

      <p className="screen-reader-status" role="status" aria-live="polite" aria-atomic="true">{feedback}</p>
    </div>
  )
}

function SemesterSection({ bootstrap, selectedId, open, onToggle, onSelect }: { bootstrap: ScheduleBootstrap; selectedId: number | null; open: boolean; onToggle: (open: boolean) => void; onSelect: (id: number) => void }) {
  const [query, setQuery] = useState("")
  const semesters = bootstrap.catalog.semesters.filter((item) => item.label.toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()))
  const selectedSemester = bootstrap.catalog.semesters.find((item) => item.id === selectedId)
  return (
    <details className="context-section" open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
      <summary><span className="section-title"><CalendarRange size={18} aria-hidden="true" />Семестры</span><span className="context-section-current">{selectedSemester?.label || "Не выбран"}</span><ChevronDown size={17} aria-hidden="true" /></summary>
      <div className="context-section-body">
        <label className="search-field"><Search size={16} aria-hidden="true" /><span className="visually-hidden">Поиск семестра</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по году и семестру" autoComplete="off" /></label>
        <div className="choice-cards" role="radiogroup" aria-label="Выберите семестр">
          {semesters.map((item) => (
            <label className={`choice-card${selectedId === item.id ? " is-selected" : ""}`} key={item.id}>
              <input type="radio" name="semester-choice" value={item.id} checked={selectedId === item.id} onChange={() => onSelect(item.id)} />
              <span className="choice-mark" aria-hidden="true">{selectedId === item.id ? <Check size={14} /> : null}</span>
              <span className="choice-card-copy"><strong>{item.label}</strong><small>Учебный период</small></span>
          </label>
          ))}
          {semesters.length === 0 && <p className="section-empty">Семестры не найдены.</p>}
        </div>
      </div>
    </details>
  )
}

function FacultyContextSection({ bootstrap, selectedId, open, onToggle, onSelect }: { bootstrap: ScheduleBootstrap; selectedId: number | null; open: boolean; onToggle: (open: boolean) => void; onSelect: (id: number) => void }) {
  const [query, setQuery] = useState("")
  const faculties = bootstrap.catalog.faculties.filter((faculty) =>
    faculty.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) &&
    bootstrap.catalog.groups.some((group) => group.faculty_id === faculty.id)
  )
  const selectedFaculty = bootstrap.catalog.faculties.find((faculty) => faculty.id === selectedId)
  return (
    <details id="faculty-context" className="context-section" open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
      <summary><span className="section-title"><BookOpen size={18} aria-hidden="true" />Факультет</span><span className="context-section-current">{selectedFaculty?.label || "Не выбран"}</span><ChevronDown size={17} aria-hidden="true" /></summary>
      <div className="context-section-body">
        <label className="search-field"><Search size={16} aria-hidden="true" /><span className="visually-hidden">Поиск факультета</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск факультета" autoComplete="off" /></label>
        <div className="choice-cards faculty-context-cards" role="radiogroup" aria-label="Выберите факультет для действий">
          {faculties.map((faculty) => <label className={`choice-card${selectedId === faculty.id ? " is-selected" : ""}`} key={faculty.id}>
            <input type="radio" name="faculty-choice" value={faculty.id} checked={selectedId === faculty.id} onChange={() => onSelect(faculty.id)} />
            <span className="choice-mark" aria-hidden="true">{selectedId === faculty.id ? <Check size={14} /> : null}</span>
            <span className="choice-card-copy"><strong>{faculty.label}</strong></span>
          </label>)}
          {faculties.length === 0 && <p className="section-empty">Факультеты не найдены.</p>}
        </div>
      </div>
    </details>
  )
}

function GroupSection({ bootstrap, query, setQuery, filteredGroups, selectedFacultyId, selectedGroupIds, selectedGroupLabels, onToggleGroup, disabled, open, onToggleSection, facultyOpen, onToggleFaculty }: {
  bootstrap: ScheduleBootstrap
  query: string
  setQuery: (value: string) => void
  selectedFacultyId: number | null
  selectedGroupIds: number[]
  selectedGroupLabels: string[]
  onToggleGroup: (id: number) => void
  disabled: boolean
  open: boolean
  onToggleSection: (open: boolean) => void
  facultyOpen: Record<string, boolean>
  onToggleFaculty: (id: number, open: boolean) => void
  filteredGroups: PlannerGroup[] | ScheduleBootstrap["catalog"]["groups"]
}) {
  const groups = filteredGroups
  const visibleFaculty = bootstrap.catalog.faculties.filter((faculty) => groups.some((group) => group.faculty_id === faculty.id))
  return (
    <details id="group-context" className="context-section" open={open} onToggle={(event) => onToggleSection(event.currentTarget.open)}>
      <summary><span className="section-title"><Users size={18} aria-hidden="true" />Группы</span><span className="context-section-current">{selectedGroupLabels.length ? `${selectedGroupLabels.slice(0, 2).join(", ")}${selectedGroupLabels.length > 2 ? ` +${selectedGroupLabels.length - 2}` : ""}` : "Группы не выбраны"}</span><span className="section-count">{selectedGroupIds.length}</span><ChevronDown size={17} aria-hidden="true" /></summary>
      <div className="context-section-body">
        <label className="search-field"><Search size={16} aria-hidden="true" /><span className="visually-hidden">Поиск группы</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск группы или курса" autoComplete="off" /></label>
        {disabled ? <p className="section-empty" role="status">Список групп относится к предыдущему семестру. Обновите список после выбора нового семестра.</p> : <div className="faculty-choice-list">
          {visibleFaculty.map((faculty) => {
            const facultyGroups = groups.filter((group) => group.faculty_id === faculty.id)
            if (facultyGroups.length === 0 && query) return null
            return (
              <details className="faculty-choice" data-faculty-id={faculty.id} key={faculty.id} open={facultyOpen[String(faculty.id)] ?? (selectedFacultyId === faculty.id || (!selectedFacultyId && visibleFaculty[0]?.id === faculty.id))} onToggle={(event) => onToggleFaculty(faculty.id, event.currentTarget.open)}>
                <summary><strong>{faculty.label}</strong><span>{facultyGroups.length} групп</span><ChevronDown size={16} aria-hidden="true" /></summary>
                <div className="group-cards">
                  {facultyGroups.map((group) => (
                    <label key={group.id} className={`choice-card group-choice${selectedGroupIds.includes(group.id) ? " is-selected" : ""}`}>
                      <input type="checkbox" name="groups[]" value={group.id} checked={selectedGroupIds.includes(group.id)} onChange={() => onToggleGroup(group.id)} />
                      <span className="choice-mark" aria-hidden="true">{selectedGroupIds.includes(group.id) ? <Check size={14} /> : null}</span>
                      <span className="choice-card-copy"><strong>{formatGroupLabel(group.label, group.course, group.funding_basis)}</strong><small>{group.course > 0 ? (group.students ? `${group.students} студентов` : "") : `Курс не указан${group.students ? ` · ${group.students} студентов` : ""}`}</small></span>
                    </label>
                  ))}
                  {facultyGroups.length === 0 && <p className="section-empty">Группы не найдены.</p>}
                </div>
              </details>
            )
          })}
          {visibleFaculty.length === 0 && <p className="section-empty">Факультеты не найдены.</p>}
        </div>}
      </div>
    </details>
  )
}

function LoadPanel({ bootstrap, query, setQuery, items, onDragStart, onChoose, selectedId, expanded, onExpandedChange }: {
  bootstrap: ScheduleBootstrap
  query: string
  setQuery: (value: string) => void
  items: Array<{ group: PlannerGroup; load: LoadEntry }>
  onDragStart: (event: DragEvent<HTMLElement>, kind: "load", id: string | number) => void
  onChoose: (id: number) => void
  selectedId: number | null
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
}) {
  return (
    <aside className={`load-panel${expanded ? "" : " load-panel--collapsed"}`} aria-label="Нагрузка выбранных групп">
      <header className="panel-heading">
        <div><h2>Нагрузка</h2><p>{bootstrap.groups.length} {pluralize(bootstrap.groups.length, "группа выбрана", "группы выбраны", "групп выбрано")}</p></div>
        {expanded && <button className="icon-button quiet-button load-panel-toggle" type="button" aria-expanded="true" aria-controls="schedule-load-content" aria-label="Свернуть нагрузку" onClick={() => onExpandedChange(false)}>
          <ChevronUp size={17} aria-hidden="true" />
        </button>}
      </header>
      <div id="schedule-load-content" hidden={!expanded}>
        <label className="search-field load-search"><Search size={16} aria-hidden="true" /><span className="visually-hidden">Поиск нагрузки</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Дисциплина или группа" autoComplete="off" /></label>
        <div className="load-list">
        {bootstrap.groups.map((group) => {
          if (group.load_failed) return <p key={group.id} className="inline-error" role="alert">Не удалось загрузить нагрузку группы {formatGroupLabel(group.label, group.course, group.funding_basis)}.</p>
          const groupEntries = items.filter((item) => item.group.id === group.id)
          return (
            <details className="load-group" key={group.id} open>
              <summary><span>{formatGroupLabel(group.label, group.course, group.funding_basis)}</span><span>{groupEntries.length} дисципл.</span><ChevronDown size={15} aria-hidden="true" /></summary>
              {groupEntries.length === 0 ? <p className="section-empty">Нагрузка не найдена.</p> : groupEntries.map(({ load }) => (
              <button key={load.id} className={`load-card${selectedId === load.id ? " is-selected" : ""}${load.complete ? " is-complete" : ""}`} type="button" draggable={bootstrap.permissions.canCreateLessons && !load.complete} onDragStart={(event) => onDragStart(event, "load", load.id)} onDragEnd={(event) => event.currentTarget.classList.remove("is-dragging")} onClick={() => onChoose(load.id)} aria-pressed={selectedId === load.id}>
                  <span className="load-card-top"><strong>{load.subject}</strong><span className="load-card-hours">{load.remaining} ч</span><span className="load-card-drag" title="Перетащить в ячейку расписания" aria-hidden="true"><GripVertical size={15} /></span></span>
                  <span className="load-card-detail">{load.activity} · {formatGroupLabel(group.label, group.course, group.funding_basis)}</span>
                  <span className="load-progress" role="progressbar" aria-label={`Заполнение нагрузки: ${load.subject}`} aria-valuemin={0} aria-valuemax={Math.max(load.control, 1)} aria-valuenow={Math.min(load.actual, load.control)}><i style={{ width: `${Math.min(100, Math.max(0, load.control ? load.actual / load.control * 100 : 0))}%` }} /></span>
                  <span className="load-card-foot">{load.teachers} · {load.room_label}</span>
                  {load.needs_assignment && <span className="load-constraint">Требуется назначить преподавателя и аудиторию</span>}
                </button>
              ))}
            </details>
          )
        })}
        </div>
      </div>
      {bootstrap.groups.some((group) => group.grid_failed) && <p className="inline-error" role="alert">Часть сеток не загрузилась. Обновите расписание перед изменением.</p>}
    </aside>
  )
}

function Inspector({ bootstrap, selectedEvent, selectedEventGroup, selectedEventLoad, selectedLoad, operationDraft, editing, saving, feedback, onMove, onEdit, onCancelEdit, onSubmitCommands, onSaveDraft, onDiscardDraft, onDelete, onRestore, onClose }: {
  bootstrap: ScheduleBootstrap
  selectedEvent: ScheduleEvent | null
  selectedEventGroup: PlannerGroup | null
  selectedEventLoad: LoadEntry | null
  selectedLoad: LoadEntry | null
  operationDraft: { commands: PlannerCommand[]; title: string } | null
  editing: boolean
  saving: boolean
  feedback: string
  onMove: () => void
  onEdit: () => void
  onCancelEdit: () => void
  onSubmitCommands: (commands: PlannerCommand[], successMessage: string) => Promise<void>
  onSaveDraft: () => void
  onDiscardDraft: () => void
  onDelete: () => void
  onRestore: () => void
  onClose: () => void
}) {
  if (operationDraft) return (
    <aside className="inspector-panel operation-preview" aria-labelledby="preview-title">
      <header className="panel-heading"><div><h2 id="preview-title">Проверка изменения</h2><p>Изменения применятся после подтверждения</p></div></header>
      <div className="preview-summary"><ArrowLeftRight size={20} aria-hidden="true" /><strong>{operationDraft.title}</strong></div>
      <p className="preview-note">Сервер проверит занятость ячейки, права доступа и ограничения учебной нагрузки.</p>
      {feedback && <p className={saving ? "inline-pending" : "inline-error"} role={saving ? "status" : "alert"}>{feedback}</p>}
      <div className="inspector-actions">
        <button className="button button-primary" type="button" onClick={onSaveDraft} disabled={saving}>{saving ? <span className="button-spinner" aria-hidden="true" /> : <Check size={17} />}<span>{saving ? "Сохраняем…" : "Подтвердить"}</span></button>
        <button className="button button-tertiary" type="button" onClick={onDiscardDraft} disabled={saving}><X size={17} /><span>Отменить</span></button>
      </div>
    </aside>
  )

  if (editing && selectedEvent && selectedEventLoad) return (
    <EditEventPanel bootstrap={bootstrap} event={selectedEvent} load={selectedEventLoad} saving={saving} onCancel={onCancelEdit} onSave={onSubmitCommands} />
  )

  if (selectedEvent) return (
    <aside className="inspector-panel" aria-labelledby="inspector-title">
      <header className="panel-heading"><div><h2 id="inspector-title">Занятие</h2><p>Параметры выбранной ячейки</p></div><button className="icon-button quiet-button inspector-close" type="button" onClick={onClose} aria-label="Снять выбор"><X size={17} /></button></header>
      <div className="event-summary"><span className="event-type-icon"><BookOpen size={20} aria-hidden="true" /></span><div><strong>{selectedEvent.subject}</strong><span>{selectedEvent.activity || "Занятие"}</span></div></div>
      <dl className="event-details">
        <div><dt>Группа</dt><dd>{selectedEventGroup ? formatGroupLabel(selectedEventGroup.label, selectedEventGroup.course, selectedEventGroup.funding_basis) : "—"}</dd></div>
        <div><dt>День</dt><dd>{weekdayNames[selectedEvent.day] || "—"}</dd></div>
        <div><dt>Время</dt><dd>{bootstrap.catalog.slots.find((slot) => slot.id === selectedEvent.time_slot_id)?.label || "—"}</dd></div>
        <div><dt>Преподаватель</dt><dd>{selectedEvent.teachers || "Не назначен"}</dd></div>
        <div><dt>Аудитория</dt><dd>{[selectedEvent.room, ...selectedEvent.additional_rooms].filter(Boolean).join(" · ") || "Не назначена"}</dd></div>
        <div><dt>Неделя</dt><dd>{weekLabel(selectedEvent.week)}</dd></div>
        {selectedEvent.subgroup > 0 && <div><dt>Подгруппа</dt><dd>{selectedEvent.subgroup}</dd></div>}
        {selectedEvent.status === "cancelled" && <div><dt>Статус</dt><dd>Отменено</dd></div>}
      </dl>
      {selectedEvent.specific_date && <p className="notice-callout">Занятие на конкретную дату изменяется через раздел «Переносы».</p>}
      {selectedEventGroup?.load_failed && <p className="notice-callout" role="status">Нагрузка не загрузилась, поэтому параметры занятия нельзя изменить.</p>}
      {feedback && <p className={saving ? "inline-pending" : "inline-error"} role={saving ? "status" : "alert"}>{feedback}</p>}
      <div className="inspector-actions inspector-actions-grid">
        {selectedEvent.status === "cancelled" ? <button className="button button-primary" type="button" onClick={onRestore} disabled={!bootstrap.permissions.canCreateLessons}><Check size={17} aria-hidden="true" /><span>Вернуть занятие</span></button> : <>
          <button className="button button-primary" type="button" onClick={onMove} disabled={!bootstrap.permissions.canCreateLessons}><ArrowLeftRight size={18} /><span>Перенести</span></button>
          <button className="button button-secondary" type="button" onClick={onEdit} disabled={Boolean(selectedEvent.specific_date) || !selectedEventLoad || !bootstrap.permissions.canCreateLessons}><Pencil size={17} /><span>Изменить</span></button>
          <button className="button button-danger" type="button" onClick={onDelete} disabled={!bootstrap.permissions.canCreateLessons}><Trash2 size={17} /><span>Отменить занятие</span></button>
        </>}
      </div>
      <p className="inspector-help">Чтобы переместить занятие, перетащите его в свободную ячейку. Изменение будет показано здесь до сохранения.</p>
    </aside>
  )

  const load = selectedLoad || null
  return (
    <aside className="inspector-panel inspector-empty" aria-labelledby="inspector-title">
      <header className="panel-heading"><div><h2 id="inspector-title">Информация</h2><p>Выберите занятие или нагрузку</p></div></header>
      {load ? (
        <>
          <div className="event-summary"><span className="event-type-icon"><Layers3 size={20} /></span><div><strong>{load.subject}</strong><span>{load.activity}</span></div></div>
          <dl className="event-details"><div><dt>Запланировано</dt><dd>{load.actual} ч</dd></div><div><dt>Осталось</dt><dd>{load.remaining} ч</dd></div><div><dt>Преподаватель</dt><dd>{load.teachers}</dd></div><div><dt>Аудитория</dt><dd>{load.room_label}</dd></div></dl>
          <p className="inspector-help">Перетащите нагрузку в пустую ячейку или выберите ячейку кнопкой «+».</p>
        </>
      ) : <p className="empty-inspector-copy">Здесь появятся сведения о выбранном занятии. Для добавления выберите нагрузку и свободную ячейку.</p>}
      {feedback && <p className={saving ? "inline-pending" : "inline-error"} role={saving ? "status" : "alert"}>{feedback}</p>}
    </aside>
  )
}

function BulkEditDialog({ events, bootstrap, saving, onClose, onStage }: {
  events: ScheduleEvent[]
  bootstrap: ScheduleBootstrap
  saving: boolean
  onClose: () => void
  onStage: (commands: PlannerCommand[]) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [drafts, setDrafts] = useState(() => events.map((event) => ({ id: event.id, slotId: event.time_slot_id, weekId: event.week_type_id, subgroup: event.subgroup, teacherIds: [...event.teacher_ids], roomIds: [...event.room_ids] })))

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    return () => dialog.close()
  }, [])

  const updateDraft = (id: string, update: (draft: (typeof drafts)[number]) => (typeof drafts)[number]) => {
    setDrafts((current) => current.map((draft) => draft.id === id ? update(draft) : draft))
  }
  const toggleId = (values: number[], id: number) => values.includes(id) ? values.filter((value) => value !== id) : [...values, id]
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const commands = events.flatMap((item) => {
      const draft = drafts.find((value) => value.id === item.id)
      if (!draft) return []
      return [{ operation: "update" as const, id: item.id, attributes: {
        day_of_week: item.day, time_slot_id: draft.slotId, week_type_id: draft.weekId,
        subgroup_number: draft.subgroup, teacher_on_kafedra_ids: draft.teacherIds,
        room_id: draft.roomIds[0] ?? null, event_room_ids: draft.roomIds.slice(1)
      } }]
    })
    if (commands.length) onStage(commands)
  }

  return <dialog className="bulk-edit-dialog" ref={dialogRef} aria-labelledby="bulk-edit-title" onCancel={(event) => { event.preventDefault(); onClose() }} onClose={onClose}>
    <header><div><h2 id="bulk-edit-title">Редактировать занятия</h2><p>{events.length} выбрано</p></div><button className="icon-button" type="button" aria-label="Закрыть редактор" onClick={onClose}>×</button></header>
    <form onSubmit={submit} aria-busy={saving}>
      {events.map((item) => {
        const draft = drafts.find((value) => value.id === item.id)
        const group = bootstrap.groups.find((value) => value.id === item.group_id)
        const load = group?.loads.find((value) => value.id === item.load_requirement_id)
        if (!draft) return null
        return <details className="bulk-edit-event" key={item.id} open>
          <summary>{group ? formatGroupLabel(group.label, group.course, group.funding_basis) : "Группа"} · {item.subject}</summary>
          <div className="bulk-edit-fields">
            <label>Время<select value={draft.slotId} disabled={saving} onChange={(change) => updateDraft(item.id, (current) => ({ ...current, slotId: Number(change.target.value) }))}>{bootstrap.catalog.slots.map((slot) => <option key={slot.id} value={slot.id}>{slot.call_number} пара · {slot.label}</option>)}</select></label>
            <label>Тип недели<select value={draft.weekId} disabled={saving} onChange={(change) => updateDraft(item.id, (current) => ({ ...current, weekId: Number(change.target.value) }))}>{bootstrap.catalog.weeks.map((week) => <option key={week.id} value={week.id}>{week.label}</option>)}</select></label>
            {load?.split_strategy === "SEPARATE" && <label>Подгруппа<select value={draft.subgroup} disabled={saving} onChange={(change) => updateDraft(item.id, (current) => ({ ...current, subgroup: Number(change.target.value) }))}><option value={0}>Вся группа</option><option value={1}>Подгруппа 1</option><option value={2}>Подгруппа 2</option></select></label>}
            <fieldset><legend>Преподаватели</legend>{load?.teacher_options.map((teacher) => <label className="check-option" key={teacher.id}><input type="checkbox" checked={draft.teacherIds.includes(teacher.id)} disabled={saving} onChange={() => updateDraft(item.id, (current) => ({ ...current, teacherIds: toggleId(current.teacherIds, teacher.id) }))} /><span>{teacher.label}</span></label>) || <p className="section-empty">Варианты преподавателей не загружены.</p>}</fieldset>
            <fieldset><legend>Аудитории</legend>{load?.room_options.map((room) => <label className="check-option" key={room.id}><input type="checkbox" checked={draft.roomIds.includes(room.id)} disabled={saving} onChange={() => updateDraft(item.id, (current) => ({ ...current, roomIds: toggleId(current.roomIds, room.id) }))} /><span>{room.label}</span></label>) || <p className="section-empty">Варианты аудиторий не загружены.</p>}</fieldset>
          </div>
        </details>
      })}
      <footer className="bulk-edit-actions"><button className="button button-tertiary" type="button" onClick={onClose} disabled={saving}>Отмена</button><button className="button button-primary" type="submit" disabled={saving || drafts.length !== events.length}>{saving ? "Сохраняем…" : "Продолжить"}</button></footer>
    </form>
  </dialog>
}

function EditEventPanel({ bootstrap, event, load, saving, onCancel, onSave }: {
  bootstrap: ScheduleBootstrap
  event: ScheduleEvent
  load: LoadEntry
  saving: boolean
  onCancel: () => void
  onSave: (commands: PlannerCommand[], successMessage: string) => Promise<void>
}) {
  const [weekTypeId, setWeekTypeId] = useState(event.week_type_id)
  const [subgroup, setSubgroup] = useState(event.subgroup)
  const [teachers, setTeachers] = useState(event.teacher_ids)
  const [rooms, setRooms] = useState(event.room_ids)
  const toggle = (values: number[], id: number, setValues: (values: number[]) => void) => setValues(values.includes(id) ? values.filter((value) => value !== id) : [...values, id])
  const submit = (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    const primaryRoom = rooms[0] ?? null
    const command: PlannerCommand = {
      operation: "update",
      id: event.id,
      attributes: {
        week_type_id: weekTypeId,
        subgroup_number: subgroup,
        teacher_on_kafedra_ids: teachers,
        room_id: primaryRoom,
        event_room_ids: rooms.slice(1)
      }
    }
    void onSave([command], "Занятие обновлено.")
  }
  return (
    <aside className="inspector-panel edit-panel" aria-labelledby="edit-title">
      <header className="panel-heading"><div><h2 id="edit-title">Изменить занятие</h2><p>{event.subject} · {event.activity}</p></div></header>
      <form className="edit-event-form" onSubmit={submit}>
        <fieldset><legend>Учебная неделя</legend>{bootstrap.catalog.weeks.map((week) => <label className="check-option" key={week.id}><input type="radio" name="week_type" checked={weekTypeId === week.id} onChange={() => setWeekTypeId(week.id)} /><span>{week.label}</span></label>)}</fieldset>
        {load.split_strategy === "SEPARATE" && <label className="field-label">Подгруппа<select value={subgroup} onChange={(fieldEvent) => setSubgroup(Number(fieldEvent.target.value))}><option value={1}>Подгруппа 1</option><option value={2}>Подгруппа 2</option></select></label>}
        <fieldset><legend>Преподаватели</legend>{load.teacher_options.length ? load.teacher_options.map((teacher) => <label className="check-option" key={teacher.id}><input type="checkbox" checked={teachers.includes(teacher.id)} onChange={() => toggle(teachers, teacher.id, setTeachers)} /><span>{teacher.label}</span></label>) : <p className="section-empty">В нагрузке нет вариантов преподавателей.</p>}</fieldset>
        <fieldset><legend>Аудитории</legend>{load.room_options.length ? load.room_options.map((room) => <label className="check-option" key={room.id}><input type="checkbox" checked={rooms.includes(room.id)} onChange={() => toggle(rooms, room.id, setRooms)} /><span>{room.label}</span></label>) : <p className="section-empty">В нагрузке нет вариантов аудиторий.</p>}</fieldset>
        <div className="inspector-actions">
          <button className="button button-primary" type="submit" disabled={saving}>{saving ? <span className="button-spinner" aria-hidden="true" /> : <Check size={17} />}<span>{saving ? "Сохраняем…" : "Сохранить"}</span></button>
          <button className="button button-tertiary" type="button" onClick={onCancel} disabled={saving}><X size={17} /><span>Отмена</span></button>
        </div>
      </form>
    </aside>
  )
}

function eventAttributes(event: {
  day: number
  slotId: number
  loadId: number
  weekId?: number
  week_type_id?: number
  subgroup?: number
  subgroup_number?: number
  teacherIds?: number[]
  teacher_ids?: number[]
  roomIds?: number[]
  room_ids?: number[]
  roomId?: number | null
  room_id?: number | null
  status?: string
}) {
  const roomId = event.roomId ?? event.room_id ?? null
  return {
    load_requirement_id: event.loadId,
    day_of_week: event.day,
    time_slot_id: event.slotId,
    week_type_id: event.weekId ?? event.week_type_id ?? 0,
    subgroup_number: event.subgroup ?? event.subgroup_number ?? 0,
    teacher_on_kafedra_ids: event.teacherIds ?? event.teacher_ids ?? [],
    room_id: roomId,
    event_room_ids: (event.roomIds ?? event.room_ids ?? []).filter((id) => id !== roomId),
    status: event.status || "scheduled"
  }
}

function matchingLoad(event: ScheduleEvent, group: PlannerGroup | undefined, sourceLoad?: LoadEntry) {
  if (!group || !sourceLoad) return null
  const expectedTeachers = sourceLoad?.teacher_ids ?? event.teacher_ids
  const expectedRooms = sourceLoad?.room_ids ?? event.room_ids
  return group.loads.find((load) =>
    load.subject_id === sourceLoad.subject_id &&
    load.activity_type_id === sourceLoad.activity_type_id &&
    load.department_id === sourceLoad.department_id &&
    load.hours_per_event === sourceLoad.hours_per_event &&
    expectedTeachers.every((id) => load.teacher_ids.includes(id)) &&
    expectedRooms.every((id) => load.room_ids.includes(id))
  ) || null
}

function availableHours(load: LoadEntry, subgroup: number) {
  if (load.split_strategy !== "SEPARATE" || !Object.keys(load.subgroup_hours || {}).length) return load.remaining
  const values = subgroup ? [load.subgroup_hours[String(subgroup)]] : Object.values(load.subgroup_hours)
  return Math.min(...values.map((item) => Math.max(0, Number(item?.control_sum || 0))))
}

function eventCost(event: ScheduleEvent, load: LoadEntry) {
  return event.week === "both" ? load.hours_per_event : load.hours_per_event / 2
}

function weekLabel(week: string) {
  if (week === "odd") return "Над чертой"
  if (week === "even") return "Под чертой"
  return "Каждую неделю"
}

function pluralize(count: number, one: string, few: string, many: string) {
  const lastTwo = count % 100
  const last = count % 10
  if (lastTwo >= 11 && lastTwo <= 14) return many
  if (last === 1) return one
  if (last >= 2 && last <= 4) return few
  return many
}

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
}
