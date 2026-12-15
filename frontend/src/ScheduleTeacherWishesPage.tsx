import { ArrowLeft, Check, RotateCcw, X } from "lucide-react"
import type { ScheduleTeacherWishesBootstrap } from "./types"

const statuses: Record<string, string> = {
  submitted: "Ожидает проверки",
  review: "Нужна проверка формулировки",
  approved: "Одобрено",
  rejected: "Отклонено"
}

const findings: Record<string, string> = {
  PROFILE_TEXT_CONTRADICTION: "Текст противоречит недоступному времени в профиле преподавателя. Профиль остаётся главным ограничением.",
  UNSUPPORTED_ROOM_CAPABILITY: "Пожелание зависит от оборудования или программ аудитории, которые пока нельзя проверить.",
  STALE_APPROVED_CONTEXT: "Профиль, нагрузка или разбор текста изменились после одобрения. Пожелание нужно проверить повторно; до этого оно не учитывается при составлении."
}

const weekdays: Record<string, string> = {
  monday: "Понедельник", tuesday: "Вторник", wednesday: "Среда",
  thursday: "Четверг", friday: "Пятница", saturday: "Суббота"
}

function proposalType(type: string) {
  if (type === "unavailable_slot") return "Избегать времени"
  if (type === "available_slot") return "Предпочтительное время"
  if (type === "consecutive_lessons") return "Пары подряд"
  return "Предложенное правило"
}

function formatSubmittedAt(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? null : new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }).format(date)
}

export function ScheduleTeacherWishesPage({ bootstrap, embedded = false }: { bootstrap: ScheduleTeacherWishesBootstrap; embedded?: boolean }) {
  const Container = embedded ? "section" : "main"
  const updateUrl = (id: string | number) => bootstrap.urls.updateWishTemplate.replace("__WISH_ID__", encodeURIComponent(String(id)))

  return <Container className="schedule-wishes-page" aria-labelledby="schedule-wishes-title">
    <header className="schedule-wishes-heading">
      <div>
        <p className="schedule-wishes-context">Расписание{bootstrap.semesterLabel ? ` · ${bootstrap.semesterLabel}` : ""}</p>
        <h1 id="schedule-wishes-title">Пожелания преподавателей</h1>
      </div>
      <a className="button button-secondary" href={bootstrap.urls.close}><ArrowLeft size={16} aria-hidden="true" />К расписанию</a>
    </header>

    {bootstrap.accessDenied ? <section className="schedule-wishes-state is-error" role="alert">
      <strong>Нет доступа к пожеланиям</strong><p>Просмотр доступен администратору с расширенными правами.</p>
    </section> : bootstrap.loadFailed ? <section className="schedule-wishes-state is-error" role="alert">
      <strong>Не удалось загрузить пожелания</strong><p>Данные не изменены. Вернитесь к расписанию и повторите запрос.</p>
      <a className="button button-secondary" href={window.location.href}>Повторить</a>
    </section> : bootstrap.wishes.length === 0 ? <section className="schedule-wishes-state" role="status">
      <strong>Пожеланий пока нет</strong><p>Для выбранного семестра преподаватели не отправляли пожелания.</p>
    </section> : <section className="schedule-wishes-list" aria-label="Список пожеланий">
      {bootstrap.wishes.map((wish) => {
        const stale = wish.findings.some((finding) => finding.code === "STALE_APPROVED_CONTEXT")
        const reviewable = bootstrap.canReview && ["submitted", "review"].includes(wish.status)
        const canWithdraw = bootstrap.canReview && wish.status === "approved"
        const target = updateUrl(wish.id)
        const submitted = formatSubmittedAt(wish.submitted_at)
        return <article className="schedule-wish-card" key={wish.id}>
          <header className="schedule-wish-card__heading">
            <div><h2>{wish.teacher_name || "Преподаватель"}</h2><p>{wish.author_role === "teacher" ? "От преподавателя" : "Добавлено администратором"}{submitted ? ` · ${submitted}` : ""}</p></div>
            <span className={`schedule-wish-status is-${["submitted", "review", "approved", "rejected"].includes(wish.status) ? wish.status : "unknown"}`}>{statuses[wish.status] || "На проверке"}</span>
          </header>
          {wish.load_requirement_id && <p className="schedule-wish-note">Запись нагрузки: {wish.load_requirement_label || "по выбранному предмету и занятию"}.</p>}
          <blockquote className="schedule-wish-quote">{wish.text}</blockquote>

          {wish.proposals.length ? <ul className="schedule-wish-proposals">{wish.proposals.map((proposal, index) => {
            const week = proposal.week_type === "even" ? "Чётные недели" : proposal.week_type === "odd" ? "Нечётные недели" : "Каждую неделю"
            const slots = proposal.slots.map((slot) => `пара ${slot.replace(/^p/, "")}`)
            const description = [proposal.display_label, proposal.weekday ? weekdays[proposal.weekday] || proposal.weekday : null, ...slots, week].filter(Boolean).join(" · ")
            return <li key={`${proposal.type}-${index}`}><strong>{proposalType(proposal.type)}</strong><span>{description}</span></li>
          })}</ul> : <p className="schedule-wish-note">Парсер не предложил применимое правило. Это сообщение не будет передано решателю.</p>}

          {wish.findings.length > 0 && <ul className="schedule-wish-findings">{wish.findings.map((finding, index) => <li key={`${finding.code}-${index}`}>{findings[finding.code] || finding.message || "Требуется решение администратора."}</li>)}</ul>}

          {reviewable && <div className="schedule-wish-actions">
            {wish.can_approve && <form action={target} method="post">
              <input type="hidden" name="authenticity_token" value={bootstrap.csrfToken} />
              <input type="hidden" name="_method" value="patch" />
              <input type="hidden" name="decision" value="approved" />
              <input type="hidden" name="revision" value={wish.revision} />
              <button className="button button-primary" type="submit"><Check size={16} aria-hidden="true" />{stale ? "Перепроверить пожелание" : "Одобрить пожелание"}</button>
            </form>}
            <form action={target} method="post">
              <input type="hidden" name="authenticity_token" value={bootstrap.csrfToken} />
              <input type="hidden" name="_method" value="patch" />
              <input type="hidden" name="decision" value="rejected" />
              <input type="hidden" name="revision" value={wish.revision} />
              <button className="button button-secondary" type="submit"><X size={16} aria-hidden="true" />Отклонить</button>
            </form>
          </div>}
          {canWithdraw && <div className="schedule-wish-actions"><form action={target} method="post">
            <input type="hidden" name="authenticity_token" value={bootstrap.csrfToken} />
            <input type="hidden" name="_method" value="patch" />
            <input type="hidden" name="decision" value="rejected" />
            <input type="hidden" name="revision" value={wish.revision} />
            <input type="hidden" name="withdraw_approval" value="1" />
            <button className="button button-secondary" type="submit"><RotateCcw size={16} aria-hidden="true" />Отозвать одобрение</button>
          </form></div>}
        </article>
      })}
    </section>}
  </Container>
}
