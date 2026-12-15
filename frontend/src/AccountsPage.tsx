import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react"
import { ArrowRight, Check, ChevronLeft, ChevronRight, Copy, GraduationCap, KeyRound, Plus, Search, Shield, UserRound, X } from "lucide-react"
import type { AccountCredentialBootstrap, AccountsBootstrap } from "./types"
import { AdminPageHeading } from "./AdminPageHeading"
import { useAdminNavigationBusy } from "./adminNavigation"

const roles = [
  ["Преподаватель", "teacher"], ["Администратор кафедры", "kafedra_admin"],
  ["Администратор факультета", "faculty_admin"], ["Планировщик", "scheduler"],
  ["Главный администратор", "super_admin"], ["Студент", "student"]
] as const

export function AccountsPage({ bootstrap }: { bootstrap: AccountsBootstrap }) {
  const [query, setQuery] = useState(bootstrap.context.query)
  const [role, setRole] = useState(bootstrap.context.role || "")
  const [status, setStatus] = useState(bootstrap.context.status || "")
  const [busy, setBusy] = useAdminNavigationBusy()
  const [editorId, setEditorId] = useState<string | null>(bootstrap.draftId)
  const [creating, setCreating] = useState(bootstrap.state.createOpen && !bootstrap.draftId)
  const returnFocus = useRef<HTMLElement | null>(null)
  const closeEditor = () => { setEditorId(null); setCreating(false) }
  const openCreate = () => { returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setEditorId(null); setCreating(true) }
  const openEdit = (id: string) => { returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setCreating(false); setEditorId(id) }
  const editorOpen = creating || editorId !== null
  const editorAccount = bootstrap.accounts.find((account) => account.id === editorId) || null
  const pageUrl = (page: number) => {
    const url = new URL(bootstrap.urls.index, window.location.href)
    if (page > 1) url.searchParams.set("page", String(page)); else url.searchParams.delete("page")
    if (bootstrap.context.query) url.searchParams.set("q", bootstrap.context.query); else url.searchParams.delete("q")
    if (bootstrap.context.role) url.searchParams.set("role", bootstrap.context.role); else url.searchParams.delete("role")
    if (bootstrap.context.status) url.searchParams.set("status", bootstrap.context.status); else url.searchParams.delete("status")
    return `${url.pathname}${url.search}`
  }
  const submit = (event: FormEvent<HTMLFormElement>) => { if (!event.currentTarget.reportValidity()) return; setBusy(true) }

  useEffect(() => {
    if (!editorOpen) {
      if (returnFocus.current?.isConnected) returnFocus.current.focus()
      return
    }
    const panel = document.querySelector<HTMLElement>("[data-account-editor]")
    const focusable = () => Array.from(panel?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])') || []).filter((node) => node.offsetParent !== null)
    focusable()[0]?.focus()
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); closeEditor(); return }
      if (event.key !== "Tab") return
      const items = focusable()
      if (!items.length) return
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus() }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus() }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [editorOpen])

  useEffect(() => {
    const onSubmitEnd = (event: Event) => {
      const form = event.target
      if (!(form instanceof HTMLFormElement) || !form.action.includes("/admin/accounts")) return
      setBusy(false)
    }
    document.addEventListener("turbo:submit-end", onSubmitEnd)
    return () => document.removeEventListener("turbo:submit-end", onSubmitEnd)
  }, [setBusy])

  return <div className="accounts-react-page" aria-busy={busy}>
    {busy && <div className="system-progress" role="status" aria-live="polite"><span /><span className="visually-hidden">Сохраняем учётную запись</span></div>}
    {bootstrap.feedback.notice && <p className="system-feedback" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="system-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}
    <AdminPageHeading className="system-page-heading" title="Учётные записи" actions={<button type="button" className="button button-primary system-main-action" onClick={openCreate}><span className="action-icon"><Plus size={18} /></span><span>Создать пользователя</span></button>} />

    <form className="accounts-react-filters" action={bootstrap.urls.index} method="get" onSubmit={submit}>
      <label className="system-search"><Search size={17} /><span className="visually-hidden">Поиск по email</span><input type="search" name="q" value={query} minLength={3} maxLength={120} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по email" /></label>
      <fieldset><legend>Роль</legend><div>{[["Все", ""], ...roles].map(([label, value]) => <label className={`accounts-filter-choice${role === value ? " is-selected" : ""}`} key={value || "all-role"}><input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} /><span>{label}</span></label>)}</div></fieldset>
      <fieldset><legend>Статус</legend><div>{[["Все", ""], ["Активна", "active"], ["Отключена", "disabled"]].map(([label, value]) => <label className={`accounts-filter-choice${status === value ? " is-selected" : ""}`} key={value || "all-status"}><input type="radio" name="status" value={value} checked={status === value} onChange={() => setStatus(value)} /><span>{label}</span></label>)}</div></fieldset>
      <div className="accounts-filter-actions"><button className="button button-secondary" type="submit" disabled={busy}>Показать<ArrowRight size={16} /></button>{(bootstrap.context.query || bootstrap.context.role || bootstrap.context.status) && <a href={bootstrap.urls.index}>Сбросить</a>}</div>
    </form>

    <section className="accounts-list-panel" aria-labelledby="accounts-list-title">
      <header><div><h2 id="accounts-list-title">Список пользователей</h2></div><span className="accounts-count">{bootstrap.accounts.length}</span></header>
      {bootstrap.state.failed ? <div className="system-state" role="alert"><strong>Список учётных записей не загрузился</strong><p>Данные не изменены. Повторите запрос.</p><a className="button button-secondary" href={window.location.href}>Повторить</a></div>
        : bootstrap.accounts.length === 0 ? <div className="system-state"><strong>Учётные записи не найдены</strong><p>Измените фильтр или создайте пользователя.</p></div>
          : <div className="accounts-table-wrap" role="region" aria-label="Список учётных записей" tabIndex={0}><table className="accounts-table"><thead><tr><th scope="col">Email</th><th scope="col">Роли</th><th scope="col">Статус</th><th scope="col">Преподаватель</th><th scope="col">Область</th><th scope="col">Разрешения</th><th scope="col"><span className="visually-hidden">Действия</span></th></tr></thead><tbody>{bootstrap.accounts.map((account) => <tr key={account.id}><th scope="row"><span className="accounts-user-icon"><UserRound size={16} /></span><strong>{account.email}</strong></th><td>{account.roleLabel}</td><td><span className={`accounts-status ${account.status === "active" ? "is-active" : "is-disabled"}`}>{account.status === "active" ? "Активна" : "Отключена"}</span></td><td>{account.teacherName || (account.teacherId ? "Преподаватель выбран" : "—")}</td><td>{scopeSummary(account.scopes)}</td><td>{account.permissionGrants.length ? account.permissionGrants.map((grant) => `${permissionLabel(grant.permission)} · ${grant.scopeName || (grant.scopeType === "university" ? "Весь университет" : "Область не найдена")}`).join(", ") : "—"}</td><td><button type="button" className="accounts-edit-button" onClick={() => openEdit(account.id)}><span className="accounts-edit-icon"><Shield size={15} /></span>Изменить</button></td></tr>)}</tbody></table></div>}
      {!bootstrap.state.failed && (bootstrap.accounts.length === 20 || bootstrap.context.page > 1) && <nav className="accounts-pagination" aria-label="Страницы учётных записей"><a href={bootstrap.context.page > 1 ? pageUrl(bootstrap.context.page - 1) : undefined} aria-disabled={bootstrap.context.page <= 1} tabIndex={bootstrap.context.page > 1 ? undefined : -1}><ChevronLeft size={16} />Назад</a><span>Страница {bootstrap.context.page}</span><a href={bootstrap.accounts.length === 20 ? pageUrl(bootstrap.context.page + 1) : undefined} aria-disabled={bootstrap.accounts.length < 20} tabIndex={bootstrap.accounts.length === 20 ? undefined : -1}>Дальше<ChevronRight size={16} /></a></nav>}
    </section>

    {editorOpen && <div className="accounts-editor-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor() }}><aside className="accounts-editor" data-account-editor role="dialog" aria-modal="true" aria-labelledby="account-editor-title"><header><div><h2 id="account-editor-title">{editorId ? "Редактирование пользователя" : "Создать пользователя"}</h2></div><button type="button" className="icon-button" onClick={closeEditor} aria-label="Закрыть редактор"><X size={18} /></button></header><AccountForm key={editorId || "create"} bootstrap={bootstrap} account={editorAccount} editing={editorId !== null} busy={busy} onSubmit={submit} /></aside></div>}
  </div>
}

function AccountForm({ bootstrap, account, editing, busy, onSubmit }: { bootstrap: AccountsBootstrap; account: AccountsBootstrap["accounts"][number] | null; editing: boolean; busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const draft = bootstrap.draft
  const [name, setName] = useState(editing ? bootstrap.draftId === account?.id ? bootstrap.draftLoginName : "" : bootstrap.draftName)
  const [email, setEmail] = useState(String(draft.email ?? account?.email ?? ""))
  const [role, setRole] = useState(String(draft.role ?? account?.role ?? "teacher"))
  const [selectedRoles, setSelectedRoles] = useState<string[]>(() => {
    const saved = Array.isArray(draft.roles) ? draft.roles.filter((value): value is string => typeof value === "string") : account?.roles
    return saved?.length ? saved : [String(draft.role ?? account?.role ?? "teacher")]
  })
  const [teacherId, setTeacherId] = useState(String(draft.teacher_id ?? account?.teacherId ?? ""))
  const [teacherLabel, setTeacherLabel] = useState(bootstrap.search.selectedTeacherLabel || account?.teacherName || "")
  const [departmentIds, setDepartmentIds] = useState<string[]>(() => {
    const rawScopes = draft.scopes && Array.isArray(draft.scopes) ? draft.scopes as Array<Record<string, unknown>> : []
    const values = rawScopes.length ? rawScopes.map((scope) => String(scope.kafedra_id ?? "")) : (account?.scopes || []).map((scope) => String(scope.departmentId ?? ""))
    return values.filter(Boolean)
  })
  const [facultyIds, setFacultyIds] = useState<string[]>(() => {
    const rawScopes = draft.scopes && Array.isArray(draft.scopes) ? draft.scopes as Array<Record<string, unknown>> : []
    const values = rawScopes.length ? rawScopes.map((scope) => String(scope.faculty_id ?? "")) : (account?.scopes || []).map((scope) => String(scope.facultyId ?? ""))
    return values.filter(Boolean)
  })
  const [permissionGrantKeys, setPermissionGrantKeys] = useState<string[]>(() => {
    const raw = Array.isArray(draft.permission_grants) ? draft.permission_grants as Array<Record<string, unknown>> : null
    const grants = raw || account?.permissionGrants.map((grant) => ({ permission: grant.permission, scope_type: grant.scopeType, scope_id: grant.scopeId })) || []
    return grants.map((grant) => permissionGrantKey(String(grant.permission ?? ""), String(grant.scope_type ?? ""), Number(grant.scope_id ?? 0)))
  })
  const [status, setStatus] = useState(String(draft.status ?? account?.status ?? "active"))
  const [password, setPassword] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [facultyQuery, setFacultyQuery] = useState("")
  const [departmentQuery, setDepartmentQuery] = useState("")
  const allowedRoles = bootstrap.state.canEditRole ? roles : bootstrap.account.role === "faculty_admin" ? roles.slice(0, 2) : [roles[0]]
  const activeRoles = bootstrap.state.canEditRole ? selectedRoles : [role]
  const teacherRole = activeRoles.includes("teacher")
  const facultyRole = activeRoles.includes("faculty_admin")
  const departmentRole = activeRoles.includes("kafedra_admin")
  const accountUrl = account ? bootstrap.urls.itemTemplate.replace("__id__", encodeURIComponent(account.id)) : bootstrap.urls.index
  const currentFilterParams = <><input type="hidden" name="page" value={bootstrap.context.page} />{bootstrap.context.query && <input type="hidden" name="q" value={bootstrap.context.query} />}{bootstrap.context.role && <input type="hidden" name="role" value={bootstrap.context.role} />}{bootstrap.context.status && <input type="hidden" name="status" value={bootstrap.context.status} />}</>
  const onNameChange = (value: string) => { setName(value); setEmail((current) => { const next = generateEmail(value, current, generatedEmail.current); if (next !== current) generatedEmail.current = next; return next }) }
  const generatedEmail = useRef("")
  const onEmailChange = (value: string) => { if (value !== generatedEmail.current) generatedEmail.current = ""; setEmail(value) }
  const chooseTeacher = (id: string, label: string) => { setTeacherId(id); setTeacherLabel(label) }
  const toggleFaculty = (id: number) => setFacultyIds((current) => current.includes(String(id)) ? current.filter((item) => item !== String(id)) : [...current, String(id)])
  const toggleDepartment = (id: number) => setDepartmentIds((current) => current.includes(String(id)) ? current.filter((item) => item !== String(id)) : [...current, String(id)])
  const toggleRole = (value: string) => setSelectedRoles((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value])
  const toggleGrant = (permission: string, scopeType: string, scopeId: number) => {
    const key = permissionGrantKey(permission, scopeType, scopeId)
    setPermissionGrantKeys((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key])
  }

  return <div className="accounts-editor-body">
    {bootstrap.draft && bootstrap.feedback.alert && <p className="system-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}
    <form action={accountUrl} method="post" onSubmit={onSubmit}>
      <input type="hidden" name="authenticity_token" value={csrfToken()} />{editing && <input type="hidden" name="_method" value="patch" />}{currentFilterParams}
      <input type="hidden" name="account[teacher_id]" value={teacherId} disabled={!teacherRole || !teacherId} />
      <input type="hidden" name="account[teacher_id]" value="" disabled={teacherRole} />
      {bootstrap.state.canManageScopes && <input type="hidden" name="account[scopes_present]" value="1" />}
      {bootstrap.state.canManageScopes && facultyRole && facultyIds.map((id) => <input key={`faculty-${id}`} type="hidden" name="account[scopes][][faculty_id]" value={id} />)}
      {bootstrap.state.canManageScopes && departmentRole && departmentIds.map((id) => <input key={`kafedra-${id}`} type="hidden" name="account[scopes][][kafedra_id]" value={id} />)}
      {bootstrap.state.canManagePermissions && <input type="hidden" name="account[permission_grants_present]" value="1" />}
      {bootstrap.state.canManagePermissions && permissionGrantKeys.map((key, index) => {
        const [permission, scopeType, scopeId] = key.split("|")
        const prefix = "account[permission_grants][" + index + "]"
        return <span className="visually-hidden" key={key}>
          <input type="hidden" name={prefix + "[permission]"} value={permission} />
          <input type="hidden" name={prefix + "[scope_type]"} value={scopeType} />
          <input type="hidden" name={prefix + "[scope_id]"} value={scopeId} />
        </span>
      })}
      <label className="accounts-form-field">ФИО для генерации логина<input type="text" name={editing ? "account_login_fio" : "account_fio"} value={name} autoComplete="name" placeholder="Иванов Иван Иванович" onChange={(event) => onNameChange(event.target.value)} /></label>
      <label className="accounts-form-field">Email / логин<input type="email" name="account[email]" value={email} autoComplete={editing ? "username" : "email"} placeholder="ivanov.i.i@milk-schedule.local" required maxLength={254} onChange={(event) => onEmailChange(event.target.value)} /></label>

      {!editing || bootstrap.state.canEditRole ? <fieldset className="accounts-role-field"><legend>{bootstrap.state.canEditRole ? "Роли" : "Роль нового пользователя"}</legend><div>{allowedRoles.map(([label, value], index) => { const checked = activeRoles.includes(value); return <label className={`accounts-role-card${checked ? " is-selected" : ""}`} key={value}><input type={bootstrap.state.canEditRole ? "checkbox" : "radio"} name={bootstrap.state.canEditRole ? "account[roles][]" : "account[role]"} value={value} checked={checked} onChange={() => bootstrap.state.canEditRole ? toggleRole(value) : setRole(value)} required={bootstrap.state.canEditRole ? selectedRoles.length === 0 && index === 0 : true} /><span className="accounts-role-icon">{value === "teacher" ? <GraduationCap size={16} /> : value === "student" ? <UserRound size={16} /> : <Shield size={16} />}</span><span>{label}</span>{checked && <Check size={15} />}</label> })}</div></fieldset> : <p className="accounts-fixed-role"><Shield size={15} />{roleLabel(role)}. Роль изменяет главный администратор.</p>}

      {teacherRole && <section className="accounts-related-search"><header><strong>Преподаватель</strong>{teacherId && <button type="button" className="accounts-clear-link" onClick={() => chooseTeacher("", "")}>Снять связь</button>}</header><AsyncChoiceSearch bootstrap={bootstrap} kind="teacher" query={searchQuery} onQuery={setSearchQuery} onChoose={chooseTeacher} selectedId={teacherId} selectedLabel={teacherLabel} placeholder="Фамилия, имя или часть фамилии" /><input type="hidden" name="account_teacher_label" value={teacherLabel} />{teacherId && <p className="accounts-selected-value" role="status">Выбран преподаватель: {teacherLabel}</p>}</section>}

      {departmentRole && bootstrap.state.canManageScopes && <fieldset className="accounts-scope-field"><legend>Кафедры для администратора кафедры</legend>{bootstrap.state.departmentsFailed ? <p className="system-feedback is-error" role="alert">Не удалось загрузить кафедры. Обновите страницу и повторите попытку.</p> : <><label className="system-search"><Search size={15} /><span className="visually-hidden">Поиск кафедры</span><input type="search" placeholder="Найти кафедру" value={departmentQuery} onChange={(event) => setDepartmentQuery(event.target.value)} /></label><div className="accounts-faculty-cards">{bootstrap.departments.filter((department) => department.label.toLocaleLowerCase("ru").includes(departmentQuery.trim().toLocaleLowerCase("ru"))).map((department) => <label className={`accounts-faculty-card${departmentIds.includes(String(department.id)) ? " is-selected" : ""}`} key={department.id}><input type="checkbox" checked={departmentIds.includes(String(department.id))} onChange={() => toggleDepartment(department.id)} /><span className="accounts-checkmark">{departmentIds.includes(String(department.id)) && <Check size={13} />}</span><span>{department.label}</span></label>)}{bootstrap.departments.length === 0 && <p>Нет доступных кафедр.</p>}</div>{departmentIds.length === 0 && <p className="accounts-form-hint">Выберите хотя бы одну кафедру для этой роли.</p>}</>}</fieldset>}
      {departmentRole && !bootstrap.state.canManageScopes && <p className="accounts-fixed-role">Область доступа определяется кафедрой администратора и не изменяется в этой форме.</p>}

      {bootstrap.state.canManageScopes && facultyRole && (editing || bootstrap.state.canSetFacultyScope) && <fieldset className="accounts-scope-field"><legend>Факультет для администратора факультета</legend>{bootstrap.state.facultiesFailed ? <p className="system-feedback is-error" role="alert">Не удалось загрузить факультеты. Обновите страницу и повторите попытку.</p> : <><label className="system-search"><Search size={15} /><span className="visually-hidden">Поиск факультета</span><input type="search" placeholder="Найти факультет" value={facultyQuery} onChange={(event) => setFacultyQuery(event.target.value)} /></label><div className="accounts-faculty-cards">{bootstrap.faculties.filter((faculty) => faculty.label.toLocaleLowerCase("ru").includes(facultyQuery.trim().toLocaleLowerCase("ru"))).map((faculty) => <label className={`accounts-faculty-card${facultyIds.includes(String(faculty.id)) ? " is-selected" : ""}`} key={faculty.id}><input type="checkbox" value={faculty.id} checked={facultyIds.includes(String(faculty.id))} onChange={() => toggleFaculty(faculty.id)} /><span className="accounts-checkmark">{facultyIds.includes(String(faculty.id)) && <Check size={13} />}</span><span>{faculty.label}</span></label>)}{bootstrap.faculties.length === 0 && <p>Нет доступных факультетов.</p>}</div></>}</fieldset>}

      {editing && bootstrap.state.canManageScopes && !facultyRole && !departmentRole && <fieldset className="accounts-scope-field"><legend>Область доступа</legend>{account?.scopes.length ? <div className="accounts-existing-scopes">{account.scopes.map((scope, index) => <span key={`${scope.facultyId || scope.departmentId}-${index}`}>{scope.facultyName || scope.departmentName || "Область не найдена"}</span>)}</div> : <p>Глобальная область доступа.</p>}</fieldset>}
      {editing && !bootstrap.state.canManageScopes && <p className="accounts-fixed-role">Область доступа определяется кафедрой администратора.</p>}

      {bootstrap.state.canManagePermissions && <fieldset className="accounts-permission-field">
        <legend>Дополнительные разрешения</legend>
        <p className="accounts-form-hint">Разрешения действуют отдельно от ролей и выдаются только главным администратором.</p>
        <label className={permissionGrantKeys.includes(permissionGrantKey("references.manage", "university", 0)) ? "accounts-permission-card is-selected" : "accounts-permission-card"}>
          <input type="checkbox" checked={permissionGrantKeys.includes(permissionGrantKey("references.manage", "university", 0))} onChange={() => toggleGrant("references.manage", "university", 0)} />
          <span><strong>Редактировать справочники</strong><small>Весь университет</small></span>
        </label>
        <details className="accounts-permission-group">
          <summary>Публикация расписания</summary>
          <label className={permissionGrantKeys.includes(permissionGrantKey("schedule.publish", "university", 0)) ? "accounts-permission-card is-selected" : "accounts-permission-card"}>
            <input type="checkbox" checked={permissionGrantKeys.includes(permissionGrantKey("schedule.publish", "university", 0))} onChange={() => toggleGrant("schedule.publish", "university", 0)} />
            <span><strong>Весь университет</strong><small>Публикация для всех факультетов</small></span>
          </label>
          <h3>Факультеты</h3>
          {bootstrap.state.facultiesFailed ? <p className="system-feedback is-error" role="alert">Не удалось загрузить факультеты для разрешений.</p> : <div className="accounts-permission-cards">{bootstrap.faculties.map((faculty) => {
            const key = permissionGrantKey("schedule.publish", "faculty", faculty.id)
            return <label className={permissionGrantKeys.includes(key) ? "accounts-permission-card is-selected" : "accounts-permission-card"} key={faculty.id}>
              <input type="checkbox" checked={permissionGrantKeys.includes(key)} onChange={() => toggleGrant("schedule.publish", "faculty", faculty.id)} />
              <span>{faculty.label}</span>
            </label>
          })}</div>}
          <h3>Кафедры</h3>
          {bootstrap.state.departmentsFailed ? <p className="system-feedback is-error" role="alert">Не удалось загрузить кафедры для разрешений.</p> : bootstrap.departments.length === 0 ? <p>Кафедры не найдены.</p> : <div className="accounts-permission-cards">{bootstrap.departments.map((department) => {
            const key = permissionGrantKey("schedule.publish", "kafedra", department.id)
            return <label className={permissionGrantKeys.includes(key) ? "accounts-permission-card is-selected" : "accounts-permission-card"} key={department.id}>
              <input type="checkbox" checked={permissionGrantKeys.includes(key)} onChange={() => toggleGrant("schedule.publish", "kafedra", department.id)} />
              <span>{department.label}</span>
            </label>
          })}</div>}
        </details>
      </fieldset>}
      <label className="accounts-form-field">{editing ? "Новый пароль" : "Пароль"}<span id="account-password-hint">Не менее 8 символов, включая букву и цифру.</span><input type="password" name="account[password]" value={password} minLength={8} aria-describedby="account-password-hint" autoComplete="new-password" placeholder={editing ? "Оставьте пустым без изменения" : "Оставьте пустым для временного пароля"} onChange={(event) => setPassword(event.target.value)} /></label>
      {!editing && <p className="accounts-form-hint">Если пароль не задан, система создаст временный пароль и покажет его один раз.</p>}
      {editing && <fieldset className="accounts-status-field"><legend>Статус</legend><div>{[["Активна", "active"], ["Отключена", "disabled"]].map(([label, value]) => <label className={`accounts-status-choice${status === value ? " is-selected" : ""}`} key={value}><input type="radio" name="account[status]" value={value} checked={status === value} onChange={() => setStatus(value)} /><span>{label}</span></label>)}</div></fieldset>}
      <div className="accounts-editor-actions"><button type="submit" className="button button-primary" disabled={busy}><Check size={16} />{editing ? "Сохранить изменения" : "Создать пользователя"}</button></div>
    </form>

    {editing && account && <form className="accounts-password-form" action={accountUrl} method="post" onSubmit={onSubmit}><input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="_method" value="patch" />{currentFilterParams}<input type="hidden" name="account[generate_password]" value="1" /><button type="submit" className="button button-secondary" disabled={busy}><KeyRound size={16} />Сгенерировать временный пароль</button></form>}
  </div>
}

function AsyncChoiceSearch({ bootstrap, kind, query, onQuery, onChoose, selectedId, selectedLabel, placeholder }: { bootstrap: AccountsBootstrap; kind: "teacher" | "department"; query: string; onQuery: (query: string) => void; onChoose: (id: string, label: string) => void; selectedId: string; selectedLabel: string; placeholder: string }) {
  const [items, setItems] = useState<Array<{ id: number; label: string }>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  useEffect(() => {
    const normalized = query.trim()
    if (normalized.length < 3) return
    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      setLoading(true)
      setError("")
      const url = new URL(bootstrap.urls.search, window.location.href)
      url.searchParams.set("kind", kind)
      url.searchParams.set("q", normalized)
      try {
        const response = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" }, signal: controller.signal })
        const result = await response.json() as { items?: Array<{ id: number; label: string }>; message?: string }
        if (!response.ok) throw new Error(result.message || "Поиск временно недоступен.")
        setItems(result.items || [])
      } catch (caught) {
        if (!controller.signal.aborted) { setItems([]); setError(caught instanceof Error ? caught.message : "Поиск временно недоступен.") }
      } finally { if (!controller.signal.aborted) setLoading(false) }
    }, 300)
    return () => { window.clearTimeout(timeout); controller.abort() }
  }, [bootstrap.urls.search, kind, query])

  const choose = (item: { id: number; label: string }) => { onChoose(String(item.id), item.label); setItems([]); setError("") }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") setItems([])
  }
  return <div className="accounts-async-search"><label className="system-search"><Search size={15} /><span className="visually-hidden">Поиск: {kind === "teacher" ? "преподаватель" : "кафедра"}</span><input type="search" value={query} minLength={3} maxLength={120} autoComplete="off" placeholder={placeholder} onChange={(event) => { const value = event.target.value; onChoose("", ""); onQuery(value); if (value.trim().length < 3) { setItems([]); setError("") } }} onKeyDown={onKeyDown} aria-expanded={items.length > 0} aria-controls={`account-${kind}-results`} aria-describedby={error ? `account-${kind}-error` : undefined} /></label>
    {loading && <p className="accounts-search-status" role="status">Ищем…</p>}{error && <p id={`account-${kind}-error`} className="accounts-search-error" role="alert">{error}</p>}
    {items.length > 0 && <div id={`account-${kind}-results`} className="accounts-search-results" role="group" aria-label={kind === "teacher" ? "Результаты поиска преподавателей" : "Результаты поиска кафедр"}>{items.map((item) => <button type="button" aria-pressed={String(item.id) === selectedId} key={item.id} onClick={() => choose(item)}>{item.label}</button>)}</div>}
    {query.trim().length >= 3 && !loading && !error && items.length === 0 && !selectedId && <p className="accounts-search-status" role="status">Совпадений нет.</p>}
    {selectedLabel && selectedId && <p className="accounts-search-current">Выбрано: <strong>{selectedLabel}</strong></p>}
  </div>
}

export function AccountCredentialPage({ bootstrap }: { bootstrap: AccountCredentialBootstrap }) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState("")
  const output = useRef<HTMLOutputElement>(null)
  const copy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard")
      await navigator.clipboard.writeText(bootstrap.credential.password)
      setCopied(true); setCopyError("")
    } catch {
      output.current?.focus()
      const selection = window.getSelection()
      const range = document.createRange()
      if (output.current) { range.selectNodeContents(output.current); selection?.removeAllRanges(); selection?.addRange(range) }
      setCopyError("Скопируйте пароль вручную: выделите его и нажмите Ctrl+C.")
      setCopied(false)
    }
  }
  return <div className="credential-react-page"><AdminPageHeading className="system-page-heading" title="Временный пароль" description={bootstrap.credential.message} /><section className="credential-panel" aria-labelledby="credential-title"><span className="credential-icon"><KeyRound size={22} /></span><h2 id="credential-title">Передайте пароль пользователю</h2><p>Пароль показан только на этой странице. Скопируйте его сейчас: после ухода со страницы он больше не будет доступен.</p><div className="credential-value"><output ref={output} tabIndex={0} aria-label="Временный пароль">{bootstrap.credential.password}</output><button className="button button-secondary" type="button" onClick={() => void copy()}><Copy size={16} />{copied ? "Скопировано" : "Скопировать"}</button></div>{copied && <p className="credential-copy-status" role="status">Пароль скопирован.</p>}{copyError && <p className="system-feedback is-error" role="alert">{copyError}</p>}<a className="button button-primary" href={bootstrap.credential.returnPath}>Вернуться к учётным записям<ArrowRight size={16} /></a></section></div>
}

function scopeSummary(scopes: AccountsBootstrap["accounts"][number]["scopes"]) {
  const labels = scopes.map((scope) => scope.facultyName || scope.departmentName).filter(Boolean)
  return labels.length ? labels.join(", ") : "Глобальная"
}

function roleLabel(role: string) { return roles.find(([, value]) => value === role)?.[0] || "Пользователь" }
function permissionGrantKey(permission: string, scopeType: string, scopeId: number) { return [permission, scopeType, scopeId].join("|") }
function permissionLabel(permission: string) {
  return permission === "references.manage" ? "Справочники" : permission === "schedule.publish" ? "Публикация" : permission
}

function generateEmail(name: string, current: string, generated: string) {
  const parts = name.trim().toLocaleLowerCase("ru").split(/\s+/).filter(Boolean)
  if (!parts.length || (current.trim() && !generated)) return current
  const transliteration: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" }
  const latin = (part: string) => Array.from(part).map((char) => transliteration[char] ?? char).join("")
  const login = [latin(parts[0]), ...parts.slice(1, 3).map((part) => latin(part).charAt(0))].filter(Boolean).join(".").replace(/[^a-z0-9.]+/g, "")
  if (!login) return current
  const next = `${login}@milk-schedule.local`
  return next
}

function csrfToken() { return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || "" }
