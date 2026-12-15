export interface SemesterOption {
  id: number
  label: string
}

export interface FacultyOption {
  id: number
  label: string
}

export interface GroupOption {
  id: number
  base_group_id: number
  speciality_id: number
  year_of_admission: number | null
  funding_basis: string
  label: string
  students: number | null
  faculty_id: number
  course: number
}

export interface TimeSlot {
  id: number
  call_number: number
  label: string
}

export interface WeekOption {
  id: number
  code: "both" | "odd" | "even" | string
  label: string
}

export interface ScheduleEvent {
  id: string
  group_id: number
  load_requirement_id: number
  department_id: number
  specific_date: string | null
  day: number
  day_of_week: number
  time_slot_id: number
  week_type_id: number
  room_id: number | null
  room_ids: number[]
  teacher_ids: number[]
  additional_rooms: string[]
  subject: string
  activity: string
  room: string
  teachers: string
  subgroup: number
  week: "both" | "odd" | "even" | string
  status: string
}

export interface ChoiceOption {
  id: number
  label: string
}

export interface LoadEntry {
  id: number
  group_id: number
  subject_id: number
  activity_type_id: number
  department_id: number
  subject: string
  activity: string
  hours_assigned: number
  teachers: string
  teacher_ids: number[]
  room_id: number | null
  room_ids: number[]
  teacher_options: ChoiceOption[]
  room_options: ChoiceOption[]
  room_label: string
  needs_assignment: boolean
  split_strategy: string
  subgroup_hours: Record<string, { actual_hours?: number; control_sum?: number }>
  actual: number
  control: number
  remaining: number
  hours_per_event: number
  complete: boolean
}

export interface PlannerGroup extends GroupOption {
  load_failed: boolean
  grid_failed: boolean
  events: ScheduleEvent[]
  loads: LoadEntry[]
}

export interface AdminNavItem {
  key: string
  label: string
  path: string
  available: boolean
}

export interface ScheduleBootstrap {
  page: "schedule"
  account: { email: string; role: string; roleLabel: string }
  navigation: AdminNavItem[]
  context: {
    semesterId: number | null
    facultyId: number | null
    groupIds: number[]
    focusGroupId: number | null
    period: string
  }
  catalog: {
    semesters: SemesterOption[]
    faculties: FacultyOption[]
    groups: GroupOption[]
    slots: TimeSlot[]
    weeks: WeekOption[]
    periods: Array<{ kind: string; label: string; start: string | null; end: string | null; available: boolean; range: string | null }>
  }
  groups: PlannerGroup[]
  selectedEvent: ScheduleEvent | null
  selectedLoad: LoadEntry | null
  permissions: { canEditGroups: boolean; canCreateLessons: boolean; canReviewWishes: boolean; canPublishSchedule: boolean }
  state: { catalogFailed: boolean; groupsFailed: boolean }
  urls: { schedule: string; planner: string; conflicts: string; generation: string; catalog: string; periodSettings: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface WorkloadRow {
  id: number
  subject: string
  activity: string
  department: string
  group_id: number
  group: string
  students: number
  planned: number
  actual: number
  remaining: number
  teachers: string
  room: string
  assignment_id: number | null
  room_reference_id: number | null
  teacher_on_kafedra_id: number | null
  room_id: number | null
  stream_groups: string[]
  teacher_options: Array<{ id: number; teacher_id: number; label: string }>
  room_options: Array<{ id: number; label: string }>
  subject_id: number
  activity_type_id: number
  hours_per_event: number
  split_strategy: string
  stream_id: number
}

export interface WorkloadBootstrap {
  page: "workload"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  mode: "faculty" | "department" | "teacher"
  context: {
    semesterId: number | null
    facultyId: number | null
    departmentId: number | null
    teacherId: number | null
    teacherQuery: string
    groupIds: number[]
    activityIds: number[]
    query: string
    page: number
    period: string
    slotDay: number | null
    slotGroup: number | null
    slotTime: number | null
    selectedRoomIds: number[]
    roomQuery: string
    subjectQuery: string
  }
  catalogs: {
    semesters: Array<{ id: number; number: number; start_year: number; end_year: number }>
    faculties: Array<{ id: number; name?: string; short_name?: string }>
    departments: Array<{ id: number; name?: string; short_name?: string }>
    groups: Array<{ id: number; label: string; students: number; course: number; faculty_id: number }>
    activityTypes: Array<{ id: number; name?: string; short_name?: string }>
    subjects: Array<{ id: number; name?: string; short_name?: string }>
    teachers: Array<{ id: number; name: string; role: string | null }>
    rooms: Array<{ id: number; name?: string; number?: string }>
    memberships: Array<{ id: number; label: string }>
  }
  rows: WorkloadRow[]
  selectedRow: WorkloadRow | null
  editableRow: WorkloadRow | null
  matchingRows: WorkloadRow[]
  wishRow: WorkloadRow | null
  wishDraft: { teacher_id?: number | string; text?: string }
  editorDraft: Record<string, string | number | string[] | number[]>
  retryGroupIds: number[]
  totals: { records: number; pages: number }
  permissions: { canCreate: boolean; canAssign: boolean; canWriteWishes: boolean }
  state: {
    contextReady: boolean
    catalogFailed: boolean
    contextFailed: boolean
    loadFailed: boolean
    subjectsFailed: boolean
    roomsFailed: boolean
    teacherSearchReady: boolean
    teacherSearchFailed: boolean
    isCreating: boolean
  }
  urls: {
    workload: string
    records: string
    recordTemplate: string
    assignments: string
    wishes: string
    noticeBatch: string
    logout: string
  }
  feedback: { notice: string | null; alert: string | null }
}

export interface TeachersBootstrap {
  page: "teachers"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  context: { query: string; departmentQuery: string; teacherId: number | null; semesterId: number | null; weekTypeId: number | null; tab: "profile" | "load" }
  teacher: { id: number; name: string; role: string } | null
  teacherForm: Record<string, string | number>
  teachers: Array<{ id: number; name: string; role: string }>
  departments: Array<{ membership_id: number; id: number; name: string; hourly: boolean }>
  departmentMatches: Array<{ id: number; name: string }>
  semesters: Array<{ id: number; number: number; start_year: number; label: string }>
  weekTypes: Array<{ id: number; code: string; label: string }>
  profileOptions: { posts: Array<{ id: number; label: string }>; degrees: Array<{ id: number; label: string }>; titles: Array<{ id: number; label: string }> }
  profileDraft: Record<string, string | number>
  createDraft: Record<string, string | number>
  createDepartmentIds: number[]
  timeSlots: Array<{ id: number; number: number; label: string }>
  days: Array<{ id: number; label: string }>
  constraints: Array<{ id: number; number: number; label: string; cells: Array<{ day: number; dayLabel: string; state: "available" | "blocked" | "neutral"; inherited: boolean; scheduled: boolean }> }>
  events: Array<{ id: number; day: number; time_slot_id: number; week_type_id: number; time: string; subject: string; activity: string; group: string; room: string; week: string }>
  workloadRows: Array<{ id: number; subject: string; activity: string; group: string; hours: number; actual_hours: number; remaining_hours: number; room: string; kafedra_id: number }>
  permissions: { editable: boolean; identityEditable: boolean; departmentsEditable: boolean; wishReviewable: boolean }
  state: {
    searchReady: boolean; searchFailed: boolean; catalogFailed: boolean; constraintContextFailed: boolean; constraintsFailed: boolean
    scheduleContextFailed: boolean; scheduleFailed: boolean; workloadFailed: boolean; profileFailed: boolean
    departmentsFailed: boolean; departmentSearchFailed: boolean; isCreating: boolean
  }
  urls: {
    teachers: string; create: string; profileTemplate: string; departmentsTemplate: string; departmentTemplate: string
    constraintTemplate: string; workload: string; schedule: string; notice: string; logout: string
  }
  feedback: { notice: string | null; alert: string | null }
}

export interface ReferenceBootstrap {
  page: "resources"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  title: string
  singular: string
  resourceKey: string
  rows: Array<Record<string, string | number | null>>
  formKey: string
  fields: Array<{ name: string; label: string; maxLength?: number; required?: boolean; type?: "text" | "number" | "time" | "choice"; options?: Array<{ id: number; label: string }> }>
  query: string
  pageNumber: number
  pageSize: number
  hasNext: boolean
  failed: boolean
  state: { canEdit: boolean; canCreate: boolean; canDelete: boolean }
  catalogLinks: Array<{ label: string; path: string; section: string }>
  urls: { index: string; create: string; itemTemplate: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface ExcelImportBootstrap {
  page: "excel_imports"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  context: { semesterLabel: string | null; page: number }
  files: Array<{ id: number; title: string; originalFilename: string; status: string; semesterId: number | null; semesterLabel: string | null; updatedAt: string | null; syncQuality: string | null; diagnostics: Record<string, unknown> }>
  state: { failed: boolean; polling: boolean; hasNext: boolean }
  urls: { index: string; upload: string; refresh: string; deleteTemplate: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface MonitoringBootstrap {
  page: "observability"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  breakers: Array<{ key: string; open: boolean }>
  requests: Array<{ controller: string; action: string; status: number; count: number }>
  durations: Array<{ controller: string; action: string; status: number; count: number; sum: number; average: number }>
  audit: Array<{ id: string; happenedAt: string; action: string; subject: string; actor: string; ip: string | null }>
  state: { auditFailed: boolean; auditEmpty: boolean }
  urls: { overview: string; retry: string; logout: string }
  services: Array<{ label: string; url: string }>
  feedback: { notice: string | null; alert: string | null }
}

export interface OverviewBootstrap {
  page: "overview"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  context: { page: number; entityType: string }
  entityOptions: Array<{ label: string; value: string }>
  events: Array<{ id: string; action: string; subject: string; actor: string; happenedAt: string; createdAt: string }>
  selected: null | { id: string; subject: string; action: string; happenedAt: string; actor: string; ip: string | null; changedFields: string[]; payload: unknown }
  state: { failed: boolean; forbidden: boolean; empty: boolean; previous: boolean; next: boolean }
  urls: { index: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface AggregateScheduleBootstrap {
  page: "aggregate_schedule"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  context: { scope: "university" | "faculty" | "kafedra"; scopeId: number; facultyId: number | null; date: string; view: "date" | "week"; semesterId: number | null }
  scopeOptions: Array<{ label: string; value: string }>
  scopeLabel: string
  faculties: Array<{ id: number; label: string }>
  departments: Array<{ id: number; label: string }>
  semesters: Array<{ id: number; label: string }>
  slots: Array<{ id: number; number: number; start: string | null; end: string | null }>
  groups: Array<{ label: string; events: Array<{ id: number; conflict: boolean; day: number; time_slot_id: number; week: string; subject: string; activity: string; teacher: string; room: string; additional_rooms: string[]; subgroup: number; status: string }> }>
  occurrences: Array<{ time: string; group: string; subject: string; activity: string; teacher: string; room: string; state: string; change: string }>
  findings: Array<{ code: string; lessons: string[] }>
  analysisErrorCount: number
  state: { scheduleFailed: boolean; empty: boolean; facultiesFailed: boolean; departmentsFailed: boolean; semestersFailed: boolean; weekGridFailed: boolean; weekEmpty: boolean; analysisFailed: boolean }
  urls: { index: string; generation: string | null; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface AccountsBootstrap {
  page: "accounts"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  context: { page: number; query: string; role: string | null; status: string | null }
  accounts: Array<{ id: string; email: string; role: string; roles: string[]; roleLabel: string; status: string; teacherId: number | null; teacherName: string; scopes: Array<{ facultyId: number | null; facultyName: string; departmentId: number | null; departmentName: string }>; permissionGrants: Array<{ permission: string; scopeType: string; scopeId: number; scopeName: string }> }>
  faculties: Array<{ id: number; label: string }>
  departments: Array<{ id: number; label: string }>
  draft: Record<string, unknown>
  draftId: string | null
  draftName: string
  draftLoginName: string
  search: { selectedTeacherLabel: string; selectedDepartmentLabel: string }
  state: { failed: boolean; facultiesFailed: boolean; departmentsFailed: boolean; canEditRole: boolean; canSetFacultyScope: boolean; canManageScopes: boolean; canManagePermissions: boolean; createOpen: boolean }
  urls: { index: string; search: string; itemTemplate: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface AccountCredentialBootstrap {
  page: "account_credential"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  credential: { message: string; password: string; returnPath: string }
  urls: { logout: string }
}

export interface StudentGroupsBootstrap {
  page: "student_groups"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  context: { query: string; facultyId: number | null; admissionDate: string | null; page: number }
  groups: Array<{ id: number; name: string; specialityId: number | null; speciality: string; year: string; fundingBasis: string; course: number | null; duration: number | null; students: number | null; semesterUrl: string }>
  faculties: Array<{ id: number; name: string }>
  specialities: Array<{ id: number; name: string }>
  years: Array<{ year: number; value: string }>
  filterYears: Array<{ year: number; value: string }>
  draft: Record<string, string | number | boolean>
  draftId: number | null
  state: { failed: boolean; hasNext: boolean; canEdit: boolean; isCreating: boolean }
  urls: { index: string; itemTemplate: string; semesterTemplate: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface StudentGroupSemestersBootstrap {
  page: "student_group_semesters"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  groupId: number
  groupName: string
  rows: Array<{ id: number; semesterNumber: number | string | null; students: number | null; duration: number | null; calendarUrl: string }>
  state: { failed: boolean; canEdit: boolean }
  draft: Record<string, string | number>
  draftId: number | null
  urls: { index: string; updateTemplate: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface HolidaysBootstrap {
  page: "holidays"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  calendarTabs: CalendarTab[]
  month: string
  monthLabel: string
  today: string
  holidays: Array<{ id: number | string; holiday_date: string; makeup_date: string | null; name: string }>
  failed: boolean
  permissions: { canEdit: boolean }
  draft: Record<string, string>
  draftId: number | string | null
  formError: string | null
  errorField: string | null
  urls: { index: string; create: string; itemTemplate: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface WeekCalendarBootstrap {
  page: "week_calendar"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  calendarTabs: CalendarTab[]
  month: string
  monthLabel: string
  today: string
  canEdit: boolean
  weeks: Array<{
    startDate: string
    current: boolean
    failed: boolean
    parity: string | null
    days: Array<{ date: string; day: number; outsideMonth: boolean; today: boolean }>
  }>
  urls: { index: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface PeriodSettingsBootstrap {
  page: "period_settings"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  calendarTabs: CalendarTab[]
  faculties: Array<{ id: number; label: string }>
  semesters: SemesterOption[]
  groups: Array<{ id: number; label: string; facultyId: number; facultyLabel: string; course: number }>
  periods: Array<{ id: number | string; kind: string; startDate: string; endDate: string }>
  context: { facultyId: number | null; semesterId: number | null; groupId: number; bulkGroupIds: number[]; ready: boolean }
  state: { facultiesFailed: boolean; semestersFailed: boolean; groupsFailed: boolean; periodsFailed: boolean }
  draft: Record<string, { start_date?: string; end_date?: string }>
  formError: string | null
  failedKind: string | null
  dateError: boolean
  urls: { index: string; create: string; bulkCreate: string; periodTemplate: string; schedule: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface SemestersBootstrap {
  page: "semesters"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  calendarTabs: CalendarTab[]
  semesters: Array<{ id: number; startYear: number; endYear: number; number: number; current: boolean }>
  pageNumber: number
  perPage: number
  state: { failed: boolean; hasPrevious: boolean; hasNext: boolean }
  draft: { startYear: number; endYear: number; number: number }
  urls: { index: string; create: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface WeekdayTransfersBootstrap {
  page: "weekday_transfers"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  calendarTabs: CalendarTab[]
  context: {
    semesterId: number | null
    facultyId: number | null
    groupSemesterId: number | null
    studentGroupId: number | null
    month: string
    sourceDate: string | null
    targetDate: string | null
  }
  semesters: Array<{ id: number; title: string; detail: string }>
  faculties: Array<{ id: number; title: string; detail: string | null }>
  groups: Array<{ studentGroupId: number; groupSemesterId: number; title: string; detail: string | null }>
  transfers: Array<{ id: number | string; transferDate: string; followsWeekday: number; studentGroupId: number | null; groupLabel: string; reason: string | null }>
  dayEvents: Array<{ id: number | string; time: string; subject: string }>
  draft: { transferDate: string; followsWeekday: number | null; studentGroupId: number | null; reason: string }
  state: { semestersFailed: boolean; facultiesFailed: boolean; transfersFailed: boolean; groupsFailed: boolean; previewFailed: boolean; previewLoaded: boolean }
  pageNumber: number
  urls: { index: string; create: string; destroyTemplate: string; batch: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface LessonTransferEvent {
  id: number | string
  date: string
  timeSlotId: number | null
  label: string
  subject: string
  activity: string
  state: string
  status: string
  room: string | null
  originalDate: string
  originalTime: string
  newDate: string
  transferId: number | string | null
  reason: string | null
  assignments: {
    teachers: Array<{ id: number; label: string; detail?: string | null }>
    rooms: Array<{ id: number; label: string }>
  }
}

export interface LessonTransfersBootstrap {
  page: "lesson_transfers"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  calendarTabs: CalendarTab[]
  context: {
    semesterId: number | null
    facultyId: number | null
    groupSemesterId: number | null
    leftDate: string
    rightDate: string
    selectedSemester?: string
    selectedFaculty?: string
    selectedGroup?: string
  }
  semesters: Array<{ id: number | string; label: string }>
  faculties: Array<{ id: number | string; label: string }>
  groups: Array<{ id: number; label: string }>
  slots: Array<{ id: number; callNumber: number | string; startTime: string; endTime: string }>
  leftEvents: LessonTransferEvent[]
  rightEvents: LessonTransferEvent[]
  journal: Array<{ id: number | string; subject: string; originalDate: string; newDate: string; type: string; cancelledAtDestination: boolean; reason: string | null; roomBefore: string | null; assignmentHistory: Array<Record<string, unknown>> }>
  state: { failed: boolean; semestersFailed: boolean; facultiesFailed: boolean; groupsFailed: boolean; slotsFailed: boolean; leftFailed: boolean; rightFailed: boolean }
  draft: { kind: string; eventId: string; attributes: Record<string, unknown>; cancellation: { eventId: string; originalDate: string; reason: string } }
  urls: { index: string; move: string; swap: string; cancel: string; batch: string; revertTemplate: string; candidates: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface RoomReservationsBootstrap {
  page: "room_reservations"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  calendarTabs: CalendarTab[]
  context: {
    roomId: number | null
    occupancyDate: string
    occupancyMode: "date" | "week"
    roomQuery: string
    teacherQuery: string
    editReservationId: string | null
    editTeacherQuery: string
    pageNumber: number
    dateFrom: string | null
    dateTo: string | null
  }
  rooms: Array<{ id: number; label: string; number?: string | null; name?: string | null; building?: string | null }>
  roomSearch: Array<{ id: number; label: string; number?: string | null; name?: string | null; building?: string | null }>
  teachers: Array<{ id: number; name: string }>
  editTeachers: Array<{ id: number; name: string }>
  timeSlots: Array<{ id: number; callNumber: number | string; startTime: string; endTime: string }>
  reservations: Array<{ id: number | string; roomId: number; teacherId: number; teacherName: string; date: string; timeSlotId: number; purpose: string | null }>
  reservationEditors: Array<{ id: number | string; roomId: number; teacherId: number; teacherName: string; date: string; timeSlotId: number; purpose: string | null }>
  occupancy: Array<{ date: string; failed: boolean; events: Array<{ id: number | string; date: string; state: string; timeSlotId: number | null; slotStartTime: string | null; slotEndTime: string | null; subject: string; detail: string; teachers: string[]; roomId: number | null; teacherId: number | null; purpose: string | null }> }>
  draft: Record<string, string | number | null>
  state: { reservationsFailed: boolean; roomsFailed: boolean; timeSlotsFailed: boolean; roomSearchFailed: boolean; teacherSearchFailed: boolean; editTeacherSearchFailed: boolean; occupancyFailed: boolean; hasRoom: boolean; hasDraft: boolean; draftId: string | null }
  urls: { index: string; create: string; itemTemplate: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface NoticeBootstrap {
  page: "notice"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  context: { query: string; teacherId: number | null; semesterId: number | null; period: string | null }
  semesters: Array<{ id: number; label: string }>
  teacherMatches: Array<{ id: number; name: string }>
  selectedTeacher: { id: number; name: string } | null
  selectedSemester: { id: number; label: string } | null
  periods: Array<{ key: string; label: string }>
  reportRows: Array<{ date: string; day: string; hours: string; groups: string; activity: string; rooms: string }>
  periodLabel: string
  rangeLabel: string | null
  state: { searchFailed: boolean; teacherNotFound: boolean; teacherFailed: boolean; semestersFailed: boolean; reportFailed: boolean; reportLoaded: boolean; configuredPeriod: boolean }
  urls: { index: string; export: string; operations: string; logout: string }
  feedback: { notice: string | null; alert: string | null }
}

export interface NoticeExportBootstrap {
  page: "notice_export"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  export: { id: string; status: "queued" | "processing" | "done" | "failed"; downloadUrl: string | null; teacherDownloads: Array<{ filename: string; downloadUrl: string }> }
  urls: { status: string; return: string; logout: string }
}

export interface ScheduleTeacherWishesBootstrap {
  page: "schedule_teacher_wishes"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  semesterLabel: string | null
  canReview: boolean
  accessDenied: boolean
  loadFailed: boolean
  wishes: Array<{
    id: string | number
    teacher_name: string | null
    author_role: string
    submitted_at: string | null
    status: string
    load_requirement_id: number | null
    load_requirement_label: string | null
    text: string
    revision: number | string
    can_approve: boolean
    proposals: Array<{ type: string; week_type: string | null; display_label: string | null; weekday: string | null; slots: string[] }>
    findings: Array<{ code: string; message: string | null }>
  }>
  urls: { close: string; updateWishTemplate: string; logout: string }
  csrfToken: string
}

export interface ScheduleAnalysisBootstrap {
  page: "schedule_analysis"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  semesterLabel: string | null
  requested: boolean
  loadFailed: boolean
  findings: Array<{
    code: string
    severity: string
    date: string | null
    message: string | null
    lessons: Array<{ label: string; url: string }>
  }>
  coverage: { checked_recurring_events: number; checked_exception_dates: number; skipped_dated_events: number }
  urls: { close: string; logout: string }
}

export interface ScheduleGenerationBootstrap {
  page: "schedule_generation"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  semesterLabel: string | null
  loadFailed: boolean
  permissions: { canEditDraft: boolean; canPublish: boolean }
  run: {
    id: string | number
    status: string
    scope_type: string
    revision: string | number
    event_sequence: number
    phase?: string
    error_code?: string
    progress: Record<string, unknown>
    proposal: Array<Record<string, unknown>>
    findings: Array<Record<string, unknown>>
    proposal_edit_options: Record<string, unknown>
  } | null
  proposalDraft: Record<string, string | number> | null
  existingEventDraft: Record<string, string | number> | null
  datedEventDraft: Record<string, string | number> | null
  urls: {
    close: string
    progress: string
    cancel: string
    publish: string
    proposalTemplate: string
    unplacedTemplate: string
    existingEventTemplate: string
    datedEventTemplate: string
    editProposalPageTemplate: string
    editExistingEventPageTemplate: string
    editDatedEventPageTemplate: string
    logout: string
  }
  csrfToken: string
  feedback: { notice: string | null; alert: string | null }
}

export interface ScheduleCombinedReviewBootstrap {
  page: "schedule_combined_review"
  account: ScheduleBootstrap["account"]
  navigation: AdminNavItem[]
  urls: { logout: string }
  review: {
    wishes: Omit<ScheduleTeacherWishesBootstrap, "page" | "account" | "navigation"> | null
    generation: Omit<ScheduleGenerationBootstrap, "page" | "account" | "navigation"> | null
    analysis: Omit<ScheduleAnalysisBootstrap, "page" | "account" | "navigation"> | null
  }
}

export interface CalendarTab {
  key: string
  label: string
  path: string
  active: boolean
}

export type AdminBootstrap = ScheduleBootstrap | ScheduleAnalysisBootstrap | ScheduleTeacherWishesBootstrap | ScheduleGenerationBootstrap | ScheduleCombinedReviewBootstrap | WorkloadBootstrap | TeachersBootstrap | ReferenceBootstrap | ExcelImportBootstrap | MonitoringBootstrap | OverviewBootstrap | AggregateScheduleBootstrap | AccountsBootstrap | AccountCredentialBootstrap | StudentGroupsBootstrap | StudentGroupSemestersBootstrap | HolidaysBootstrap | WeekCalendarBootstrap | PeriodSettingsBootstrap | SemestersBootstrap | WeekdayTransfersBootstrap | LessonTransfersBootstrap | RoomReservationsBootstrap | NoticeBootstrap | NoticeExportBootstrap

export interface PlannerCommand {
  operation: "create" | "update" | "delete" | "stream" | "shared" | "extend"
  id?: string | number
  attributes?: Record<string, unknown>
}
