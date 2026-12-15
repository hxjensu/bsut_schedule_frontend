import { type FormEvent } from "react"
import { ChevronDown, ChevronLeft, ChevronRight, Eye, X } from "lucide-react"
import type { OverviewBootstrap } from "./types"
import { AdminPageHeading } from "./AdminPageHeading"
import { useAdminNavigationBusy } from "./adminNavigation"

export function OverviewPage({ bootstrap }: { bootstrap: OverviewBootstrap }) {
  const [busy, setBusy] = useAdminNavigationBusy()
  const urlFor = (options: { page?: number; event?: string | null } = {}) => {
    const params = new URLSearchParams()
    const page = options.page ?? bootstrap.context.page
    if (page > 1) params.set("page", String(page))
    if (bootstrap.context.entityType) params.set("entity_type", bootstrap.context.entityType)
    if (options.event) params.set("event", options.event)
    return `${bootstrap.urls.index}${params.size ? `?${params}` : ""}`
  }
  const applyFilter = (event: FormEvent<HTMLFormElement>) => {
    if (!event.currentTarget.reportValidity()) return
    setBusy(true)
  }

  return <div className="overview-react-page" aria-busy={busy}>
    {busy && <div className="system-progress" role="status" aria-live="polite"><span /><span className="visually-hidden">Загружаем журнал действий</span></div>}
    <AdminPageHeading className="system-page-heading" title="Журнал действий" />
    {bootstrap.feedback.alert && <p className="system-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}

    <details className="overview-filter" open={Boolean(bootstrap.context.entityType)}>
      <summary><span>Фильтр по объектам</span><ChevronDown size={16} /></summary>
      <form action={bootstrap.urls.index} method="get" onSubmit={applyFilter}>
        <input type="hidden" name="page" value="1" />
        <fieldset><legend className="visually-hidden">Тип объекта</legend>
          <label className={`overview-filter-card${!bootstrap.context.entityType ? " is-selected" : ""}`}><input type="radio" name="entity_type" value="" defaultChecked={!bootstrap.context.entityType} /><span>Все объекты</span></label>
          {bootstrap.entityOptions.map((option) => <label className={`overview-filter-card${bootstrap.context.entityType === option.value ? " is-selected" : ""}`} key={option.value}><input type="radio" name="entity_type" value={option.value} defaultChecked={bootstrap.context.entityType === option.value} /><span>{option.label}</span></label>)}
        </fieldset>
        <button className="button button-secondary" type="submit" disabled={busy}>Применить фильтр</button>
      </form>
    </details>

    <section className={`overview-workspace${bootstrap.selected ? " has-selection" : ""}`} aria-label={bootstrap.selected ? "Журнал действий и сведения о записи" : "Журнал действий"}>
      <div className="overview-journal">
        <header><h2>История</h2><span className="overview-count">{bootstrap.events.length}</span></header>
        {bootstrap.state.failed ? <div className="system-state" role="alert"><strong>{bootstrap.state.forbidden ? "Нет доступа к журналу" : "Журнал временно недоступен"}</strong><p>{bootstrap.state.forbidden ? "Для просмотра журнала нужны дополнительные права." : "Данные не изменены. Повторите запрос позже."}</p><a className="button button-secondary" href={window.location.href}>Повторить</a></div>
          : bootstrap.state.empty ? <div className="system-state"><strong>Событий пока нет</strong><p>Изменения появятся здесь после работы с данными.</p></div>
            : <><div className="overview-table-scroll" role="region" aria-label="Таблица журнала действий" tabIndex={0}><table className="overview-table"><thead><tr><th scope="col">Событие</th><th scope="col">Пользователь</th><th scope="col">Время</th><th scope="col"><span className="visually-hidden">Подробности</span></th></tr></thead><tbody>{bootstrap.events.map((event) => <tr className={bootstrap.selected?.id === event.id ? "is-selected" : ""} key={event.id}><td><strong>{event.action}</strong><span>{event.subject}</span></td><td>{event.actor}</td><td><time dateTime={event.createdAt}>{event.happenedAt}</time></td><td><a href={urlFor({ event: event.id })} aria-label={`Сведения о событии ${event.id}`}><Eye size={14} aria-hidden="true" /><span>Сведения</span></a></td></tr>)}</tbody></table></div>
              <nav className="overview-pagination" aria-label="Страницы журнала"><a href={bootstrap.state.previous ? urlFor({ page: bootstrap.context.page - 1 }) : undefined} aria-disabled={!bootstrap.state.previous} tabIndex={bootstrap.state.previous ? undefined : -1}><ChevronLeft size={17} /><span>Назад</span></a><span>Страница {bootstrap.context.page}</span><a href={bootstrap.state.next ? urlFor({ page: bootstrap.context.page + 1 }) : undefined} aria-disabled={!bootstrap.state.next} tabIndex={bootstrap.state.next ? undefined : -1}><span>Дальше</span><ChevronRight size={17} /></a></nav></>}
      </div>

      <aside className={`overview-inspector${bootstrap.selected ? " is-populated" : ""}`} aria-labelledby="overview-inspector-title">
        {bootstrap.selected ? <><header><div><span className="system-eyebrow">СОБЫТИЕ №{bootstrap.selected.id}</span><h2 id="overview-inspector-title">{bootstrap.selected.subject}</h2></div><a className="icon-button" href={urlFor()} aria-label="Закрыть сведения"><X size={17} /></a></header>
            <p className="overview-inspector-action">{bootstrap.selected.action}</p>
            <dl><div><dt>Время</dt><dd>{bootstrap.selected.happenedAt}</dd></div><div><dt>Пользователь</dt><dd>{bootstrap.selected.actor}</dd></div><div><dt>IP-адрес</dt><dd>{bootstrap.selected.ip || "—"}</dd></div><div><dt>Изменённые поля</dt><dd>{bootstrap.selected.changedFields.join(", ") || "—"}</dd></div></dl>
            {bootstrap.selected.payload && typeof bootstrap.selected.payload === "object" && Object.keys(bootstrap.selected.payload).length > 0 && <details className="overview-payload"><summary>Данные события<ChevronDown size={15} /></summary><pre>{JSON.stringify(bootstrap.selected.payload, null, 2)}</pre></details>}
          </> : <div className="overview-inspector-empty"><h2 id="overview-inspector-title">Выберите событие</h2></div>}
      </aside>
    </section>
  </div>
}
