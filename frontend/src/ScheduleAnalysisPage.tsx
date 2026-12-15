import { ArrowLeft, CircleAlert, CircleCheck, TriangleAlert } from "lucide-react"
import type { ScheduleAnalysisBootstrap } from "./types"

const labels: Record<string, string> = {
  TEACHER_CLASH: "Преподаватель ведёт два занятия одновременно",
  ROOM_CLASH: "Аудитория занята двумя занятиями",
  ROOM_RESERVED: "Аудитория зарезервирована",
  GROUP_CLASH: "У группы два занятия одновременно",
  TEACHER_UNAVAILABLE: "Занятие попадает на недоступное время преподавателя",
  TEACHER_SOFT_PREFERENCE_NOT_MET: "Утверждённое мягкое пожелание не выполнено"
}

export function ScheduleAnalysisPage({ bootstrap, embedded = false }: { bootstrap: ScheduleAnalysisBootstrap; embedded?: boolean }) {
  const Container = embedded ? "section" : "main"
  const errors = bootstrap.findings.filter((finding) => finding.severity === "error").length
  const preferenceReviews = bootstrap.findings.filter((finding) => finding.code === "TEACHER_SOFT_PREFERENCE_NOT_MET").length

  return <Container className="schedule-analysis-page" aria-labelledby="schedule-analysis-title">
    <header className="schedule-analysis-heading">
      <div>
        <p className="schedule-analysis-context">Расписание{bootstrap.semesterLabel ? ` · ${bootstrap.semesterLabel}` : ""}</p>
        <h1 id="schedule-analysis-title">Проверка расписания</h1>
      </div>
      <a className="button button-secondary" href={bootstrap.urls.close}><ArrowLeft size={16} aria-hidden="true" />К расписанию</a>
    </header>

    {!bootstrap.requested ? <section className="schedule-analysis-state" role="status">
      <CircleAlert size={20} aria-hidden="true" /><div><strong>Нужен контекст расписания</strong><p>Выберите семестр и факультет, чтобы проверить занятия, даты исключений и бронирования.</p></div>
    </section> : bootstrap.loadFailed ? <section className="schedule-analysis-state is-error" role="alert">
      <CircleAlert size={20} aria-hidden="true" /><div><strong>Проверка не выполнена</strong><p>Расписание не изменено. Вернитесь к расписанию и повторите запрос.</p></div>
      <a className="button button-secondary" href={window.location.href}>Повторить</a>
    </section> : <>
      <section className={`schedule-analysis-summary${errors ? " has-errors" : " is-clear"}`} aria-live="polite" role="status">
        {errors ? <CircleAlert size={22} aria-hidden="true" /> : <CircleCheck size={22} aria-hidden="true" />}
        <div><strong>{errors ? `Найдено ошибок: ${errors}.` : "Ошибок в проверенной части расписания не найдено."}</strong>
          {preferenceReviews > 0 && <p>Не учтено мягких пожеланий преподавателей: {preferenceReviews}. Они не являются ошибками расписания.</p>}
        </div>
      </section>

      <section className="schedule-analysis-coverage" aria-label="Объём проверки">
        <div><strong>{bootstrap.coverage.checked_recurring_events}</strong><span>повторяющихся занятий проверено</span></div>
        <div><strong>{bootstrap.coverage.checked_exception_dates}</strong><span>дат исключений проверено</span></div>
        <div><strong>{bootstrap.coverage.skipped_dated_events}</strong><span>занятий вне периода пропущено</span></div>
        <p>Также проверены бронирования и указанная вместимость аудиторий.</p>
      </section>

      {bootstrap.findings.length === 0 ? <section className="schedule-analysis-state is-clear" role="status">
        <CircleCheck size={20} aria-hidden="true" /><div><strong>Замечаний нет</strong><p>В выбранной области расписания конфликтов не обнаружено.</p></div>
      </section> : <section className="schedule-analysis-findings" aria-label="Найденные замечания">
        {bootstrap.findings.map((finding, index) => {
          const isReview = finding.severity === "review"
          return <article className={`schedule-analysis-finding${isReview ? " is-review" : " is-error"}`} key={`${finding.code}-${finding.date || ""}-${index}`}>
            <div className="schedule-analysis-finding__marker" aria-hidden="true">{isReview ? <TriangleAlert size={18} /> : <CircleAlert size={18} />}</div>
            <div className="schedule-analysis-finding__body">
              <h2>{labels[finding.code] || "Конфликт расписания"}</h2>
              {finding.message && <p>{finding.message}</p>}
              {finding.date && <time dateTime={finding.date}>{finding.date}</time>}
              {finding.lessons.length > 0 && <ul>{finding.lessons.map((lesson, lessonIndex) => <li key={`${lesson.url}-${lessonIndex}`}><a href={lesson.url}>{lesson.label || "Открыть занятие"}</a></li>)}</ul>}
            </div>
            <span className="schedule-analysis-finding__kind">{isReview ? "Проверить" : "Ошибка"}</span>
          </article>
        })}
      </section>}
    </>}
  </Container>
}
