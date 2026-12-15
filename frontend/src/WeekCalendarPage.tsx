import { type FormEvent } from "react"
import { CalendarRange, ChevronLeft, ChevronRight, CircleAlert, Save, SlidersHorizontal } from "lucide-react"
import type { WeekCalendarBootstrap } from "./types"
import { CalendarTabs } from "./CalendarTabs"
import { AdminPageHeading } from "./AdminPageHeading"
import { useAdminNavigationBusy } from "./adminNavigation"

function monthPath(path: string, month: string) {
  const url = new URL(path, window.location.origin)
  url.searchParams.set("month", month)
  return `${url.pathname}${url.search}`
}

function shiftMonth(value: string, amount: number) {
  const [year, month] = value.split("-").map(Number)
  const date = new Date(year, month - 1 + amount, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

function dateLabel(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(new Date(year, month - 1, day))
}

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
}

export function WeekCalendarPage({ bootstrap }: { bootstrap: WeekCalendarBootstrap }) {
  const [busy, setBusy] = useAdminNavigationBusy()
  const submit = (event: FormEvent<HTMLFormElement>) => {
    if (!event.currentTarget.reportValidity()) return
    setBusy(true)
  }

  return <div className="week-calendar-react" aria-busy={busy}>
    {busy && <div className="calendar-progress" role="status"><span /><span className="visually-hidden">Сохраняем тип недели</span></div>}
    <AdminPageHeading className="system-page-heading calendar-page-heading" title="Типы учебных недель" description="Чётность недель для расписания" />
    <CalendarTabs tabs={bootstrap.calendarTabs} />
    {bootstrap.feedback.notice && <p className="calendar-feedback" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="calendar-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}

    <section className="week-calendar-panel" aria-labelledby="week-calendar-title">
      <header className="calendar-toolbar">
        <div><h2 id="week-calendar-title">{bootstrap.monthLabel}</h2><p>Над чертой и под чертой задают чередование учебных недель.</p></div>
        <nav className="calendar-month-nav" aria-label="Навигация по месяцам">
          <a className="icon-button" href={monthPath(bootstrap.urls.index, shiftMonth(bootstrap.month, -1))} onClick={() => setBusy(true)} aria-label="Предыдущий месяц"><ChevronLeft size={19} /></a>
          <a className="button button-tertiary calendar-today" href={monthPath(bootstrap.urls.index, bootstrap.today.slice(0, 7))} onClick={() => setBusy(true)}>Сегодня</a>
          <a className="icon-button" href={monthPath(bootstrap.urls.index, shiftMonth(bootstrap.month, 1))} onClick={() => setBusy(true)} aria-label="Следующий месяц"><ChevronRight size={19} /></a>
        </nav>
      </header>

      <div className="week-parity-legend" aria-label="Обозначения чётности недель">
        <span><i className="is-odd" aria-hidden="true" />Над чертой</span>
        <span><i className="is-even" aria-hidden="true" />Под чертой</span>
      </div>
      <div className="week-parity-list">
        {bootstrap.weeks.map((week) => {
          const lastDay = week.days.at(-1)?.date || week.startDate
          return <article className={`week-parity-card${week.parity === "even" ? " is-even" : " is-odd"}${week.current ? " is-current" : ""}`} key={week.startDate}>
            <header className="week-parity-heading">
              <div><span className="week-parity-icon"><CalendarRange size={17} /></span><div><h3>{dateLabel(week.startDate)} — {dateLabel(lastDay)}</h3><p>{week.current ? "Текущая неделя" : `Неделя с ${dateLabel(week.startDate)}`}</p></div></div>
              {week.failed ? <span className="week-status is-error"><CircleAlert size={15} />Нет данных</span> : <span className={`week-status${week.parity === "even" ? " is-even" : " is-odd"}`}>{week.parity === "even" ? "Под чертой" : "Над чертой"}</span>}
            </header>
            <div className="week-parity-days" aria-label={`Дни недели с ${dateLabel(week.startDate)}`}>
              {week.days.map((day, index) => <div className={`week-parity-day${day.outsideMonth ? " is-outside" : ""}${day.today ? " is-today" : ""}`} key={day.date}>
                <span>{["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"][index]}</span><time dateTime={day.date}>{day.day}</time>
              </div>)}
            </div>
            {week.failed ? <div className="week-parity-error" role="alert"><span>Не удалось загрузить тип этой недели.</span><a href={window.location.href}>Повторить</a></div> : bootstrap.canEdit && <details className="week-parity-editor" key={`${week.startDate}:${week.parity}`}>
              <summary><SlidersHorizontal size={16} />Изменить неделю</summary>
              <form action={monthPath(bootstrap.urls.index, bootstrap.month)} method="post" onSubmit={submit}>
                <input type="hidden" name="authenticity_token" value={csrfToken()} />
                <input type="hidden" name="_method" value="patch" />
                <input type="hidden" name="date" value={week.startDate} />
                <input type="hidden" name="month" value={bootstrap.month} />
                <label>Тип недели<select name="parity" defaultValue={week.parity || "odd"}><option value="odd">Над чертой</option><option value="even">Под чертой</option></select></label>
                <label>Применить<select name="mode" defaultValue="week"><option value="week">Только к этой неделе</option><option value="following">Перестроить последующие недели</option></select></label>
                <p className="week-parity-warning">Перестроение удалит настроенные исключения и точки пересчёта с этой недели и далее. Изменение одной недели их не затронет.</p>
                <button className="button button-primary" type="submit" disabled={busy}><Save size={16} />{busy ? "Сохраняем…" : "Сохранить"}</button>
              </form>
            </details>}
          </article>
        })}
      </div>
    </section>
  </div>
}
