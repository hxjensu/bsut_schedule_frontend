import type { ReactNode } from "react"
import {
  Activity, ArrowLeftRight, Bell, BookOpen, CalendarDays, CalendarRange,
  ChartNoAxesColumn, FileSpreadsheet, GraduationCap, LayoutGrid, ScrollText,
  ShieldCheck, Users
} from "lucide-react"

type AdminPageHeadingProps = {
  className?: string
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}

export function AdminPageHeading({ className = "", title, description, actions }: AdminPageHeadingProps) {
  const titleText = typeof title === "string" ? title.toLocaleLowerCase("ru") : ""
  const HeadingIcon = titleText.includes("распис") ? CalendarDays
    : titleText.includes("нагруз") ? ChartNoAxesColumn
      : titleText.includes("извещ") ? Bell
        : titleText.includes("преподав") ? Users
          : titleText.includes("импорт") ? FileSpreadsheet
          : titleText.includes("монитор") ? Activity
            : titleText.includes("перенос") ? ArrowLeftRight
                : titleText.includes("недел") ? CalendarRange
                  : titleText.includes("нерабоч") || titleText.includes("бронир") ? CalendarDays
                    : titleText.includes("извещ") ? Bell
                      : titleText.includes("календар") || titleText.includes("семестр") || titleText.includes("период") ? CalendarRange
                : titleText.includes("учёт") || titleText.includes("пользоват") || titleText.includes("доступ") ? ShieldCheck
                  : titleText.includes("журнал") ? ScrollText
                    : titleText.includes("групп") || titleText.includes("справоч") || titleText.includes("дисциплин") ? BookOpen
                      : titleText.includes("студент") ? GraduationCap : LayoutGrid
  return <header className={`admin-page-heading ${className}`.trim()}>
    <div className="admin-page-heading__identity">
      <span className="admin-page-heading__mark" aria-hidden="true"><HeadingIcon size={24} strokeWidth={1.8} /></span>
      <div className="admin-page-heading__copy">
        <h1>{title}</h1>
        {description != null && <p>{description}</p>}
      </div>
    </div>
    {actions != null && <div className="admin-page-heading__actions">{actions}</div>}
  </header>
}
