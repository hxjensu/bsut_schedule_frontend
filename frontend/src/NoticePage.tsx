import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { ArrowLeft, Download, Printer, Search } from "lucide-react"
import type { NoticeBootstrap, NoticeExportBootstrap } from "./types"
import { navigateAdmin, useAdminNavigationBusy } from "./adminNavigation"
import { AdminPageHeading } from "./AdminPageHeading"
import { formatGroupList } from "./groupDisplay"

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
}

function noticeUrl(bootstrap: NoticeBootstrap, overrides: Partial<NoticeBootstrap["context"]> = {}) {
  const context = { ...bootstrap.context, ...overrides }
  const url = new URL(bootstrap.urls.index, window.location.origin)
  if (context.query) url.searchParams.set("q", context.query)
  if (context.teacherId) url.searchParams.set("teacher_id", String(context.teacherId))
  if (context.semesterId) url.searchParams.set("semester_id", String(context.semesterId))
  if (context.period) url.searchParams.set("period", context.period)
  return `${url.pathname}${url.search}`
}

export function NoticePage({ bootstrap }: { bootstrap: NoticeBootstrap }) {
  const [query, setQuery] = useState(bootstrap.context.query)
  const [busy, setBusy] = useAdminNavigationBusy()
  const [exporting, setExporting] = useState(false)
  const supportedPeriod = ["lecture_week", "exam_session"].includes(bootstrap.context.period || "")

  useEffect(() => {
    if (query === bootstrap.context.query) return
    const timer = window.setTimeout(() => {
      if (query.trim().length >= 3 || (query.length === 0 && bootstrap.context.query.length > 0)) {
        setBusy(true)
        navigateAdmin(noticeUrl(bootstrap, { query: query.trim(), teacherId: null }))
      }
    }, 350)
    return () => window.clearTimeout(timer)
  }, [bootstrap, query, setBusy])

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (query.trim().length < 3) return
    setBusy(true)
    navigateAdmin(noticeUrl(bootstrap, { query: query.trim(), teacherId: null }))
  }

  return <div className="notice-react-page" aria-busy={busy || exporting}>
    <AdminPageHeading className="notice-react-heading" title="Извещение преподавателю" description="Расписание на выбранный учебный период" />
    {bootstrap.feedback.notice && <p className="feedback feedback-success" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="feedback feedback-error" role="alert">{bootstrap.feedback.alert}</p>}
    {busy && <p className="inline-pending" role="status"><span className="button-spinner" aria-hidden="true" />Обновляем данные преподавателей</p>}

    <section className="notice-react-context" aria-labelledby="notice-context-heading">
      <header><div><h2 id="notice-context-heading">Параметры извещения</h2></div></header>
      <form className="notice-react-search" action={bootstrap.urls.index} method="get" onSubmit={submitSearch}>
        <label htmlFor="notice-teacher-search">Преподаватель</label>
        <div><Search size={17} aria-hidden="true" /><input id="notice-teacher-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} minLength={3} maxLength={120} autoComplete="off" placeholder="Фамилия или имя" /><button className="button button-primary" type="submit" disabled={busy || query.trim().length < 3}><Search size={15} />Найти</button></div>
      </form>
      {query.length > 0 && query.trim().length < 3 && <p className="notice-react-hint">Введите не менее трёх букв.</p>}
      {bootstrap.state.searchFailed && <NoticeState error title="Поиск временно недоступен" detail="Повторите запрос позже." action={<a className="button button-secondary" href={window.location.href}>Повторить</a>} />}
      {!bootstrap.state.searchFailed && bootstrap.teacherMatches.length > 0 && <details className="notice-react-step notice-react-choice-section" open={!bootstrap.selectedTeacher} aria-labelledby="teacher-matches-heading"><summary><h3 id="teacher-matches-heading">Результаты поиска</h3><span>{bootstrap.teacherMatches.length} найдено</span><span className="notice-react-choice-chevron" aria-hidden="true" /></summary><div className="notice-react-cards">{bootstrap.teacherMatches.map((teacher) => <a href={noticeUrl(bootstrap, { teacherId: teacher.id })} key={teacher.id} className={teacher.id === bootstrap.context.teacherId ? "is-selected" : undefined} aria-current={teacher.id === bootstrap.context.teacherId ? "page" : undefined} onClick={() => setBusy(true)}>{teacher.name}</a>)}</div></details>}
      {query.trim().length >= 3 && bootstrap.teacherMatches.length === 0 && !bootstrap.state.searchFailed && !bootstrap.selectedTeacher && <p className="notice-react-hint">Преподаватели не найдены.</p>}
      {bootstrap.state.teacherNotFound && <NoticeState error title="Преподаватель не найден" detail="Запись могла быть удалена. Выполните поиск заново." />}
      {bootstrap.state.teacherFailed && <NoticeState error title="Не удалось открыть преподавателя" detail="Повторите загрузку или выберите другого преподавателя." action={<a className="button button-secondary" href={window.location.href}>Повторить</a>} />}
      {bootstrap.selectedTeacher && <section className="notice-react-step"><h3>Выбранный преподаватель</h3><p className="notice-react-selected">{bootstrap.selectedTeacher.name}</p></section>}

      {bootstrap.state.semestersFailed ? <NoticeState error title="Семестры временно недоступны" detail="Контекст преподавателя сохранён." action={<a className="button button-secondary" href={window.location.href}>Повторить</a>} /> : <details className="notice-react-step notice-react-choice-section" open={!bootstrap.context.semesterId} aria-labelledby="notice-semester-heading"><summary><h3 id="notice-semester-heading">Семестр</h3><span className="notice-react-choice-current">{bootstrap.selectedSemester?.label || "Выберите семестр"}</span><span className="notice-react-choice-count">{bootstrap.semesters.length} доступно</span><span className="notice-react-choice-chevron" aria-hidden="true" /></summary><div className="notice-react-cards">{bootstrap.semesters.map((semester) => <a href={noticeUrl(bootstrap, { semesterId: semester.id })} key={semester.id} className={semester.id === bootstrap.context.semesterId ? "is-selected" : undefined} aria-current={semester.id === bootstrap.context.semesterId ? "page" : undefined} onClick={() => setBusy(true)}>{semester.label}</a>)}{bootstrap.semesters.length === 0 && <p className="notice-react-hint" role="status">Семестры не найдены.</p>}</div></details>}

      {bootstrap.selectedTeacher && bootstrap.context.semesterId && <section className="notice-react-step" aria-labelledby="notice-period-heading"><h3 id="notice-period-heading">Период</h3><div className="notice-react-periods">{bootstrap.periods.map((period) => <a key={period.key} href={noticeUrl(bootstrap, { period: period.key })} className={period.key === bootstrap.context.period ? "is-selected" : undefined} aria-current={period.key === bootstrap.context.period ? "page" : undefined} onClick={() => setBusy(true)}>{period.label}</a>)}</div></section>}
    </section>

    {bootstrap.state.reportFailed ? <NoticeState error title="Извещение временно недоступно" detail="Выбранные параметры сохранены. Повторите загрузку." action={<a className="button button-secondary" href={window.location.href}>Повторить</a>} /> : bootstrap.state.reportLoaded ? <section className="notice-react-report" aria-labelledby="notice-report-heading">
      <header><div><p>{bootstrap.periodLabel}</p><h2 id="notice-report-heading">{bootstrap.selectedTeacher?.name}</h2><span>{bootstrap.selectedSemester?.label}{bootstrap.rangeLabel ? ` · ${bootstrap.rangeLabel}` : ""}</span></div><div className="notice-react-actions"><span>{bootstrap.reportRows.length} занятий</span><button className="button button-secondary" type="button" onClick={() => window.print()} disabled={bootstrap.reportRows.length === 0}><Printer size={16} />Печать</button><form action={bootstrap.urls.export} method="post" onSubmit={() => setExporting(true)}><input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="teacher_id" value={bootstrap.context.teacherId || ""} /><input type="hidden" name="semester_id" value={bootstrap.context.semesterId || ""} /><input type="hidden" name="period" value={bootstrap.context.period || ""} /><input type="hidden" name="q" value={bootstrap.context.query} /><button className="button button-primary" type="submit" disabled={exporting || bootstrap.reportRows.length === 0 || !supportedPeriod}><Download size={16} />{exporting ? "Готовим PDF…" : "Скачать PDF"}</button></form></div></header>
      {bootstrap.reportRows.length ? <div className="notice-react-table-wrap" role="region" aria-label="Таблица извещения с горизонтальной прокруткой" tabIndex={0}><table className="notice-react-table"><thead><tr><th scope="col">Число</th><th scope="col">Часы</th><th scope="col">Поток, группа</th><th scope="col">Вид занятий</th><th scope="col">Аудитория</th></tr></thead><tbody>{bootstrap.reportRows.map((row, index) => <tr key={`${row.date}-${index}`}><td><strong>{row.day}</strong></td><td>{row.hours}</td><td>{formatGroupList(row.groups)}</td><td>{row.activity}</td><td>{row.rooms}</td></tr>)}</tbody></table></div> : <NoticeState title={bootstrap.state.configuredPeriod ? "Занятий не найдено" : "Период не настроен"} detail={bootstrap.state.configuredPeriod ? "В выбранном диапазоне у преподавателя нет занятий." : "В календаре групп преподавателя нет дат для этого периода."} action={!bootstrap.state.configuredPeriod && <a className="button button-secondary" href={`${bootstrap.urls.operations}?semester_id=${bootstrap.context.semesterId || ""}`}>Настроить периоды</a>} />}
    </section> : <NoticeState title="Выберите преподавателя и период" detail="Семестр выбран по текущему учебному году. При необходимости измените его выше." />}
  </div>
}

export function NoticeExportPage({ bootstrap }: { bootstrap: NoticeExportBootstrap }) {
  const isPending = ["queued", "processing"].includes(bootstrap.export.status)
  useEffect(() => {
    if (!isPending) return
    const timer = window.setTimeout(() => navigateAdmin(bootstrap.urls.status), 2500)
    return () => window.clearTimeout(timer)
  }, [bootstrap.urls.status, isPending])

  const done = bootstrap.export.status === "done"
  const failed = bootstrap.export.status === "failed"
  return <div className="notice-export-react">
    <a className="button button-tertiary" href={bootstrap.urls.return}><ArrowLeft size={16} />К извещению</a>
    <section aria-live="polite" aria-busy={isPending}>
      <p className="notice-export-react__status">{done ? "Готово" : failed ? "Не сформировано" : "В очереди"}</p>
      <h1>{done ? "Файлы сформированы" : failed ? "Не удалось подготовить PDF" : "PDF формируется"}</h1>
      {done ? <>
        {bootstrap.export.downloadUrl && <a className="button button-primary" href={bootstrap.export.downloadUrl} rel="noreferrer" data-turbo="false" data-native-navigation><Download size={16} />Скачать общий PDF</a>}
        {bootstrap.export.teacherDownloads.length > 0 && <details className="notice-export-files"><summary>Отдельные извещения ({bootstrap.export.teacherDownloads.length})</summary><ul>{bootstrap.export.teacherDownloads.map((file) => <li key={file.downloadUrl}><a href={file.downloadUrl} rel="noreferrer" data-turbo="false" data-native-navigation>{file.filename}</a></li>)}</ul></details>}
        <p>Ссылки действуют ограниченное время. При необходимости откройте эту страницу снова.</p>
      </> : failed ? <p>Исходные данные сохранены. Вернитесь к извещению и создайте новый экспорт.</p> : <><p>Страница проверит результат автоматически. Не создавайте экспорт повторно.</p><div className="notice-export-spinner" role="status" aria-label="Формирование PDF" /></>}
      <a href={bootstrap.urls.return} className="button button-secondary">Вернуться</a>
    </section>
  </div>
}

function NoticeState({ title, detail, error = false, action }: { title: string; detail: string; error?: boolean; action?: ReactNode }) {
  return <div className={`notice-react-state${error ? " is-error" : ""}`} role={error ? "alert" : "status"}><strong>{title}</strong><span>{detail}</span>{action}</div>
}
