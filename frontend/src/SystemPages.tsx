import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react"
import { ArrowDownToLine, ArrowRight, Check, ChevronLeft, ChevronRight, CloudUpload, FileSpreadsheet, Pencil, Plus, RefreshCw, Search, ShieldAlert, Trash2, X } from "lucide-react"
import type { ExcelImportBootstrap, MonitoringBootstrap, ReferenceBootstrap } from "./types"
import { AdminPageHeading } from "./AdminPageHeading"
import { useAdminNavigationBusy } from "./adminNavigation"

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
}

export function ReferencePage({ bootstrap }: { bootstrap: ReferenceBootstrap }) {
  const [query, setQuery] = useState(bootstrap.query)
  const [editing, setEditing] = useState<Record<string, string | number | null> | null>(null)
  const [busy, setBusy] = useAdminNavigationBusy()
  const [catalogOpen, setCatalogOpen] = useState<Record<string, boolean>>({})
  const visibleRows = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("ru")
    if (!normalized) return bootstrap.rows
    return bootstrap.rows.filter((row) => Object.values(row).some((value) => String(value ?? "").toLocaleLowerCase("ru").includes(normalized)))
  }, [bootstrap.rows, query])
  const editUrl = (id: string | number | null | undefined) => bootstrap.urls.itemTemplate.replace("__id__", String(id ?? ""))
  const pageUrl = (page: number) => { const url = new URL(bootstrap.urls.index, window.location.href); url.searchParams.set("page", String(page)); if (bootstrap.query) url.searchParams.set("q", bootstrap.query); return `${url.pathname}${url.search}` }
  const fields = bootstrap.fields
  const catalogSections = [...new Set(bootstrap.catalogLinks.map((link) => link.section))]

  return <div className="references-page" aria-busy={busy}>
    {busy && <div className="system-progress" role="status" aria-live="polite"><span /><span className="visually-hidden">Сохраняем изменения</span></div>}
    {bootstrap.feedback.notice && <p className="feedback feedback-success" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="feedback feedback-error" role="alert">{bootstrap.feedback.alert}</p>}
    <AdminPageHeading className="system-page-heading" title={bootstrap.title} actions={bootstrap.state.canCreate && <button type="button" className="button button-primary system-main-action" onClick={() => setEditing({})}><span className="action-icon"><Plus size={18} /></span><span>Добавить запись</span></button>} />
    <nav className="reference-catalog-nav" aria-label="Справочники по разделам">{catalogSections.map((section) => {
      const links = bootstrap.catalogLinks.filter((link) => link.section === section)
      const isCurrentSection = links.some((link) => link.label === bootstrap.title)
      return <details
        className={`reference-catalog-group${isCurrentSection ? " is-current" : ""}`}
        key={section}
        open={catalogOpen[section] ?? isCurrentSection}
        onToggle={(event) => {
          const isOpen = event.currentTarget.open
          setCatalogOpen((current) => ({ ...current, [section]: isOpen }))
        }}
      >
        <summary><span>{section}</span><small>{links.length}</small></summary>
        <div>{links.map((link) => <a key={link.path} href={link.path} aria-current={link.label === bootstrap.title ? "page" : undefined} className={link.label === bootstrap.title ? "is-current" : ""}>{link.label}<ArrowRight size={14} /></a>)}</div>
      </details>
    })}</nav>
    <section className="references-workbench">
      <div className="references-list-panel">
        <div className="references-toolbar">
          <div className="references-count"><strong>{bootstrap.rows.length}</strong><span>{bootstrap.rows.length === 1 ? "запись" : "записей"} на странице</span></div>
          <label className="system-search"><Search size={17} /><span className="visually-hidden">Поиск в справочнике</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Найти ${bootstrap.singular.toLocaleLowerCase("ru")}`} /></label>
        </div>
        {bootstrap.failed ? <SystemState icon={<ShieldAlert size={22} />} title="Справочник не загрузился" text="Данные не изменены. Повторите запрос." action={<a className="button button-secondary" href={window.location.href}><RefreshCw size={16} />Повторить</a>} /> : visibleRows.length === 0 ? <SystemState icon={<Search size={22} />} title={query ? "Совпадений нет" : "Записей пока нет"} text={query ? "Измените поисковый запрос." : "Добавьте первую запись справочника."} /> : <div className="reference-table-wrap" role="region" aria-label={`${bootstrap.title}, прокручиваемая таблица`} tabIndex={0}>
          <table className="resource-table reference-table">
            <caption className="visually-hidden">{bootstrap.title}, страница {bootstrap.pageNumber}</caption>
            <thead><tr>{fields.length ? fields.map((field) => <th scope="col" key={field.name}>{field.label}</th>) : <th scope="col">Запись</th>}<th scope="col">Действия</th></tr></thead>
            <tbody>{visibleRows.map((row, index) => <tr key={String(row.id ?? index)} className={editing?.id === row.id ? "is-selected" : undefined}>
              {fields.length ? fields.map((field) => {
                const value = row[field.name]
                const choice = field.type === "choice" ? field.options?.find((option) => String(option.id) === String(value))?.label : undefined
                return <td key={field.name}>{choice ?? (value == null || value === "" ? "—" : String(value))}</td>
              }) : <td>{referenceTitle(row)}</td>}
              <td><div className="reference-row-actions">
                {bootstrap.state.canEdit && <button type="button" className="reference-edit-button" onClick={() => setEditing(row)} aria-label={`Изменить: ${referenceTitle(row)}`}><Pencil size={16} /><span>Изменить</span></button>}
                {!bootstrap.state.canEdit && bootstrap.state.canDelete && <DeleteReferenceForm action={editUrl(row.id)} label={referenceTitle(row)} />}
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>}
        {!bootstrap.failed && bootstrap.rows.length > 0 && <nav className="reference-pagination" aria-label="Страницы справочника">
          <span>Страница {bootstrap.pageNumber}</span><div><a className={`icon-button${bootstrap.pageNumber <= 1 ? " is-disabled" : ""}`} aria-disabled={bootstrap.pageNumber <= 1} href={bootstrap.pageNumber <= 1 ? undefined : pageUrl(bootstrap.pageNumber - 1)} aria-label="Предыдущая страница"><ChevronLeft size={17} /></a><a className={`icon-button${!bootstrap.hasNext ? " is-disabled" : ""}`} aria-disabled={!bootstrap.hasNext} href={!bootstrap.hasNext ? undefined : pageUrl(bootstrap.pageNumber + 1)} aria-label="Следующая страница"><ChevronRight size={17} /></a></div>
        </nav>}
      </div>
      {editing && <div className="reference-editor" role="region" aria-labelledby="reference-editor-title">
        <header><div><h2 id="reference-editor-title">{editing.id ? "Изменить запись" : `Добавить: ${bootstrap.singular.toLocaleLowerCase("ru")}`}</h2></div><button type="button" className="icon-button" onClick={() => setEditing(null)} aria-label="Закрыть"><X size={18} /></button></header>
        <form action={editing.id ? editUrl(editing.id) : bootstrap.urls.create} method="post" onSubmit={() => setBusy(true)}>
          <input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="page" value={bootstrap.pageNumber} />{bootstrap.query && <input type="hidden" name="q" value={bootstrap.query} />}{editing.id && <input type="hidden" name="_method" value="patch" />}
          <div className="reference-editor-fields">{fields.map((field) => field.type === "choice" ? <ReferenceChoiceField key={field.name} field={field} name={`${bootstrap.formKey}[${field.name}]`} value={editing[field.name]} onChange={(value) => setEditing({ ...editing, [field.name]: value })} /> : <label key={field.name}>{field.label}<input type={field.type || "text"} name={`${bootstrap.formKey}[${field.name}]`} value={String(editing[field.name] ?? "")} maxLength={field.maxLength} required={field.required ?? true} onChange={(event) => setEditing({ ...editing, [field.name]: event.target.value })} /></label>)}</div>
          <div className="reference-editor-actions"><button type="button" className="button button-tertiary" onClick={() => setEditing(null)}>Отмена</button><button className="button button-primary" type="submit"><Check size={17} />{editing.id ? "Сохранить" : "Добавить"}</button></div>
        </form>
        {editing.id && bootstrap.state.canDelete && <DeleteReferenceForm action={editUrl(editing.id)} label={String(editing.name ?? "запись")} />}
      </div>}
    </section>
  </div>
}

export function ExcelImportPage({ bootstrap }: { bootstrap: ExcelImportBootstrap }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [feedback, setFeedback] = useState(bootstrap.feedback.alert || bootstrap.feedback.notice || "")
  const [files, setFiles] = useState(bootstrap.files)
  const [error, setError] = useState(bootstrap.state.failed ? "Список файлов временно недоступен." : "")
  const polling = files.some((file) => ["uploaded", "processing"].includes(file.status))
  const pageUrl = (page: number) => { const url = new URL(bootstrap.urls.index, window.location.href); url.searchParams.set("page", String(page)); return `${url.pathname}${url.search}` }
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(bootstrap.urls.refresh, { credentials: "same-origin", headers: { Accept: "application/json" } })
      if (!response.ok) throw new Error("refresh")
      const data = await response.json() as { files: ExcelImportBootstrap["files"]; failed: boolean }
      setFiles(data.files)
      setError(data.failed ? "Список файлов временно недоступен." : "")
    } catch { setError("Не удалось обновить список. Проверьте соединение и повторите попытку.") }
  }, [bootstrap.urls.refresh])
  const upload = async (file?: File) => {
    if (!file || busy) return
    if (!/\.xlsx?$/i.test(file.name)) { setFeedback("Поддерживаются файлы .xls и .xlsx."); return }
    setBusy(true); setFeedback("Файл загружается…")
    const form = new FormData(); form.set("file", file); form.set("authenticity_token", csrfToken())
    try {
      const response = await fetch(bootstrap.urls.upload, { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: form })
      const data = await response.json() as { message?: string }
      if (!response.ok) throw new Error(data.message || "Не удалось загрузить файл.")
      setFeedback(data.message || "Файл отправлен на обработку.")
      await refresh()
    } catch (caught) { setFeedback(caught instanceof Error ? caught.message : "Сервис загрузки временно недоступен.") }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = "" }
  }
  const drop = (event: DragEvent<HTMLElement>) => { event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files[0]) }
  const onSelect = (event: ChangeEvent<HTMLInputElement>) => void upload(event.currentTarget.files?.[0])
  useEffect(() => {
    if (!polling) return
    const interval = window.setInterval(() => void refresh(), 5000)
    return () => window.clearInterval(interval)
  }, [polling, refresh])
  const removeFile = async (id: number) => {
    if (!window.confirm("Удалить файл из списка загрузок?")) return
    setBusy(true)
    try { const response = await fetch(bootstrap.urls.deleteTemplate.replace("__id__", String(id)), { method: "DELETE", credentials: "same-origin", headers: { "X-CSRF-Token": csrfToken(), Accept: "application/json" } }); if (!response.ok) throw new Error(); setFiles((rows) => rows.filter((file) => file.id !== id)); setFeedback("Файл удалён.") }
    catch { setFeedback("Не удалось удалить файл. Повторите попытку.") }
    finally { setBusy(false) }
  }
  return <div className="excel-react-page" aria-busy={busy}>
    {busy && <div className="system-progress" role="status" aria-live="polite"><span /><span className="visually-hidden">Идёт обработка файла</span></div>}
    <AdminPageHeading className="system-page-heading" title="Импорт из Excel" description={bootstrap.context.semesterLabel ? <>Текущий семестр: <strong>{bootstrap.context.semesterLabel}</strong></> : "Файл будет загружен без привязки к семестру."} actions={<button className="button button-secondary" type="button" onClick={() => { setBusy(true); void refresh().finally(() => setBusy(false)) }} disabled={busy}><RefreshCw size={17} className={busy ? "system-spin" : ""} />Обновить список</button>} />
    {feedback && <p className={`system-feedback${/ошиб|не удалось|поддерживаются/i.test(feedback) ? " is-error" : ""}`} role={/ошиб|не удалось|поддерживаются/i.test(feedback) ? "alert" : "status"}>{feedback}</p>}
    <section className={`excel-drop-card${dragging ? " is-dragging" : ""}`} onDragEnter={(event) => { event.preventDefault(); setDragging(true) }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false) }} onDrop={drop} aria-label="Зона загрузки Excel">
      <div className="excel-drop-icon"><CloudUpload size={29} strokeWidth={1.8} /></div><div className="excel-drop-copy"><h2>{busy ? "Файл обрабатывается" : dragging ? "Отпустите файл для загрузки" : "Перетащите файл сюда"}</h2><p>Форматы .xls и .xlsx, не более 20 МБ.</p></div>
      <input ref={fileRef} type="file" accept=".xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onSelect} className="visually-hidden" id="excel-file-input" disabled={busy} /><label className="button button-primary excel-select-button" htmlFor="excel-file-input" aria-disabled={busy}><ArrowDownToLine size={17} />Выбрать файл</label>
    </section>
    <section className="excel-files-panel" aria-labelledby="excel-files-title"><header><div><h2 id="excel-files-title">Файлы</h2></div><span className="excel-file-count">{files.length}</span></header>
      {error ? <SystemState icon={<ShieldAlert size={22} />} title="Список файлов не загрузился" text={error} action={<button className="button button-secondary" onClick={() => { setBusy(true); void refresh().finally(() => setBusy(false)) }}><RefreshCw size={16} />Повторить</button>} /> : files.length === 0 ? <SystemState icon={<FileSpreadsheet size={23} />} title="Загрузок пока нет" text="Перетащите сюда первый файл или выберите его с компьютера." /> : <div className="excel-file-list">{files.map((file) => {
        const issues = diagnosticMessages(file.diagnostics)
        return <article className="excel-file-row" key={file.id}><span className="excel-file-symbol"><FileSpreadsheet size={20} /></span><div className="excel-file-details"><strong>{file.originalFilename || file.title}</strong><span>{file.title} · {file.semesterLabel || "Семестр не указан"}</span>{file.syncQuality === "needs_review" && issues.length > 0 && <details className="excel-file-issues"><summary>Причины проверки · {issues.length}</summary><ul>{issues.map((issue, index) => <li key={`${file.id}-${index}`}>{issue}</li>)}</ul></details>}</div><time>{formatDate(file.updatedAt)}</time><span className={`excel-status is-${file.status}`}>{statusLabel(file.status, file.syncQuality)}</span><button className="icon-button" type="button" onClick={() => void removeFile(file.id)} aria-label={`Удалить ${file.originalFilename || file.title}`} disabled={busy}><Trash2 size={16} /></button></article>
      })}</div>}
      {!error && (bootstrap.context.page > 1 || bootstrap.state.hasNext) && <nav className="excel-pagination" aria-label="Навигация по файлам"><a className={bootstrap.context.page <= 1 ? "is-disabled" : ""} aria-disabled={bootstrap.context.page <= 1} href={bootstrap.context.page <= 1 ? undefined : pageUrl(bootstrap.context.page - 1)}><ChevronLeft size={16} />Назад</a><span>{bootstrap.context.page}</span><a className={!bootstrap.state.hasNext ? "is-disabled" : ""} aria-disabled={!bootstrap.state.hasNext} href={!bootstrap.state.hasNext ? undefined : pageUrl(bootstrap.context.page + 1)}>Дальше<ChevronRight size={16} /></a></nav>}
    </section>
  </div>
}

export function MonitoringPage({ bootstrap }: { bootstrap: MonitoringBootstrap }) {
  return <div className="monitoring-react-page">
    <AdminPageHeading className="system-page-heading" title="Мониторинг" actions={<a className="button button-secondary" href={bootstrap.urls.overview}><ArrowRight size={17} aria-hidden="true" />Полный журнал</a>} />
    {bootstrap.feedback.alert && <p className="system-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}
    <div className="monitoring-overview-grid">
      <MonitorTable title="Состояние сервисов" caption="Автоматические выключатели" columns={["Ключ", "Состояние"]} rows={bootstrap.breakers.map((row) => [row.key, row.open ? "Открыт" : "Закрыт", row.open ? "warning" : "ok"])} empty="Нет данных о выключателях." />
      <MonitorTable title="Счётчики запросов" caption="HTTP-запросы" columns={["Контроллер", "Действие", "Код", "Запросы"]} rows={bootstrap.requests.map((row) => [row.controller, row.action, String(row.status), String(row.count)])} empty="Запросы ещё не зарегистрированы." />
      <MonitorTable title="Длительность ответов" caption="Производительность" columns={["Контроллер", "Действие", "Запросов", "Всего, с", "Среднее, с"]} rows={bootstrap.durations.map((row) => [row.controller, row.action, String(row.count), row.sum.toFixed(3), row.average.toFixed(3)])} empty="Данные о длительности ещё не зарегистрированы." wide />
    </div>
    {bootstrap.services.length > 0 && <nav className="monitoring-services" aria-label="Сервисы мониторинга"><strong>Сервисы</strong>{bootstrap.services.map((service) => <a key={service.label} href={service.url} target="_blank" rel="noopener noreferrer">{service.label}<ArrowRight size={15} /></a>)}</nav>}
    <MonitorTable title="Последние действия" caption="Аудит" columns={["Время", "Действие", "Объект", "Пользователь", "IP", ""]} rows={bootstrap.audit.map((row) => [row.happenedAt, row.action, row.subject, row.actor, row.ip || "—", row.id])} empty={bootstrap.state.auditFailed ? "Журнал действий временно недоступен." : "Записей аудита пока нет."} actionUrl={bootstrap.urls.overview} wide />
  </div>
}

function MonitorTable({ title, caption, columns, rows, empty, wide = false, actionUrl }: { title: string; caption: string; columns: string[]; rows: string[][]; empty: string; wide?: boolean; actionUrl?: string }) {
  return <section className={`monitor-table-card${wide ? " is-wide" : ""}`} aria-label={title} aria-description={caption}><header><h2>{title}</h2></header>{rows.length === 0 ? <p className="monitor-empty">{empty}</p> : <div className="monitor-table-scroll" role="region" aria-label={title} tabIndex={0}><table><thead><tr>{columns.map((column, index) => <th key={`${column}-${index}`} scope="col">{column}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.slice(0, columns.length).map((value, cell) => <td key={`${cell}-${index}`}>{actionUrl && cell === columns.length - 1 && columns[cell] === "" ? <a className="monitor-row-link" href={`${actionUrl}?${new URLSearchParams({ event: value })}`}>Открыть</a> : cell === 1 && row[columns.length] === "warning" ? <span className="monitor-status is-warning">{value}</span> : cell === 1 && row[columns.length] === "ok" ? <span className="monitor-status is-ok">{value}</span> : value}</td>)}</tr>)}</tbody></table></div>}{actionUrl && <a className="monitor-table-link" href={actionUrl}>Открыть журнал<ArrowRight size={15} /></a>}</section>
}

function SystemState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return <div className="system-state">{icon}<div><strong>{title}</strong><p>{text}</p>{action}</div></div>
}

function ReferenceChoiceField({ field, name, value, onChange }: { field: ReferenceBootstrap["fields"][number]; name: string; value: unknown; onChange: (value: string) => void }) {
  const [query, setQuery] = useState("")
  const options = (field.options || []).filter((option) => option.label.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru")))
  return <fieldset className="reference-choice-field"><legend>{field.label}</legend><label className="reference-choice-search"><Search size={15} /><span className="visually-hidden">Поиск: {field.label}</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти вариант" /></label><div className="reference-choice-grid">{options.map((option) => <label className={`reference-choice-card${String(value ?? "") === String(option.id) ? " is-selected" : ""}`} key={option.id}><input type="radio" name={name} value={option.id} checked={String(value ?? "") === String(option.id)} required={field.required ?? true} onChange={(event) => onChange(event.target.value)} /><span className="reference-choice-mark">{String(value ?? "") === String(option.id) && <Check size={13} />}</span><span>{option.label}</span></label>)}</div>{options.length === 0 && <p>{field.options?.length ? "Совпадений нет." : "Варианты пока не загружены."}</p>}</fieldset>
}

function DeleteReferenceForm({ action, label }: { action: string; label: string }) {
  const [busy, setBusy] = useAdminNavigationBusy()
  return <form action={action} method="post" onSubmit={(event) => { if (!window.confirm(`Удалить запись «${label}»?`)) event.preventDefault(); else setBusy(true) }}><input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="_method" value="delete" /><button className="reference-delete" type="submit" disabled={busy} aria-label={`Удалить: ${label}`}><Trash2 size={16} /><span>Удалить</span></button></form>
}

function statusLabel(status: string, quality: string | null) {
  if (["processed", "completed"].includes(status) && quality === "needs_review") return "Требуется проверка"
  return ({ uploaded: "Загружен", processing: "Обрабатывается", processed: "Обработан", completed: "Обработан", invalid: "Заменён новой версией", failed: "Ошибка обработки" } as Record<string, string>)[status] || "Статус неизвестен"
}

function diagnosticMessages(diagnostics: Record<string, unknown>): string[] {
  const nested = (...path: string[]) => path.reduce<unknown>((value, key) => value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined, diagnostics)
  const count = (...path: string[]) => {
    const value = nested(...path)
    return Array.isArray(value) ? value.length : Number(value) || 0
  }
  const messages: string[] = []
  const add = (value: number, message: string) => { if (value > 0) messages.push(`${message}: ${value}`) }
  if (nested("missing_semester")) messages.push("Для нагрузки не указан семестр")
  add(count("unknown_semesters"), "Не найдены семестры")
  add(count("unavailable_sources"), "Недоступны исходные файлы")
  add(count("room_equipment", "missing_rooms"), "Связи оборудования ожидают аудитории")
  add(count("room_equipment", "missing_buildings"), "Аудитории ожидают корпус")
  add(count("room_equipment", "missing_room_types"), "Аудитории ожидают тип")
  add(count("room_equipment", "missing_equipment_types"), "Связи оборудования ожидают тип оборудования")
  add(count("room_equipment", "invalid_values"), "Проверьте значения оборудования")
  add(count("plans", "missing_speciality_rows"), "Планы ожидают специальности")
  const teacherConflicts = nested("teachers", "conflicting_teacher_codes_by_field")
  if (teacherConflicts && typeof teacherConflicts === "object") add(Object.values(teacherConflicts as Record<string, unknown>).reduce<number>((sum, value) => sum + (Number(value) || 0), 0), "Различающиеся поля преподавателей")
  add(count("teacher_departments", "missing_departments"), "Связи преподавателей ожидают кафедру")
  add(count("specialities", "missing_faculty_rows"), "Специальности ожидают факультет")
  add(count("departments", "missing_faculty_rows"), "Кафедры ожидают факультет")
  add(count("specialities", "ambiguous_names"), "Неоднозначные названия специальностей")
  add(count("groups", "unresolved_legacy_group_ids"), "Группы ожидают специальность")
  add(count("plans", "placeholder_speciality_codes"), "Специальности без полного названия")
  const reports = nested("semesters")
  if (reports && typeof reports === "object") {
    const rows = Object.values(reports as Record<string, unknown>).filter((value): value is Record<string, unknown> => Boolean(value && typeof value === "object"))
    const sum = (key: string, subkey: string) => rows.reduce((total, report) => total + (Number((report[key] as Record<string, unknown> | undefined)?.[subkey]) || 0), 0)
    add(sum("hours", "ambiguous_group"), "Неоднозначные группы в нагрузке")
    add(sum("hours", "missing_plan_link") + sum("hours", "missing_subject") + sum("hours", "missing_department") + sum("hours", "invalid_keys"), "Строки часов требуют справочников")
    add(sum("hours", "ambiguous_plan_rows"), "Строки часов без номера дисциплины требуют проверки")
    add(sum("hours", "conflicting_plan_rows"), "Противоречивые строки часов требуют исправления")
    add(sum("hours", "invalid_hours_rows"), "Недопустимые значения часов требуют исправления")
    add(sum("hours", "manual_conflicts"), "Сохранены вручную изменённые часы")
    add(sum("assignments", "skipped"), "Не сопоставлены назначения преподавателей")
    add(sum("assignments", "no_supported_activity"), "Другие виды нагрузки требуют проверки")
    add(sum("assignments", "additional_existing_assignments"), "Сохранены дополнительные назначения преподавателей")
    for (const report of rows) {
      const examples = (report.hours as Record<string, unknown> | undefined)?.review_examples
      if (examples && typeof examples === "object") for (const items of Object.values(examples as Record<string, unknown>)) {
        if (Array.isArray(items)) for (const item of items.slice(0, 3)) {
          if (item && typeof item === "object") {
            const row = item as Record<string, unknown>
            if (row.file_id && row.row_number) messages.push(`Пример: файл №${row.file_id}, строка ${row.row_number}, план ${row.plan_code ?? "—"}, дисциплина ${row.subject_code ?? "—"}`)
          }
        }
      }
    }
  }
  add(count("groups", "ambiguous_cohorts"), "Группы требуют уточнения")
  return messages
}

function formatDate(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short" }).format(date)
}

function referenceTitle(row: Record<string, string | number | null>) {
  if (row.start_time && row.end_time) return `${String(row.start_time).slice(0, 5)}–${String(row.end_time).slice(0, 5)}`
  return String(row.name ?? row.title ?? row.number ?? row.code ?? "Без названия")
}
