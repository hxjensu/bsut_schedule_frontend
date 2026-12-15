import type { CalendarTab } from "./types"
import { ArrowLeftRight, Building2, CalendarDays, CalendarRange, Clock3, GraduationCap } from "lucide-react"

function calendarTabIcon(key: string) {
  const props = { size: 17, strokeWidth: 1.9, "aria-hidden": true as const }
  switch (key) {
    case "periods": return <Clock3 {...props} />
    case "weeks": return <CalendarRange {...props} />
    case "semesters": return <GraduationCap {...props} />
    case "reservations": return <Building2 {...props} />
    case "transfers": return <ArrowLeftRight {...props} />
    default: return <CalendarDays {...props} />
  }
}

export function CalendarTabs({ tabs }: { tabs: CalendarTab[] }) {
  return <nav className="calendar-tabs" aria-label="Разделы календаря">
    {tabs.map((tab) => <a href={tab.path} key={tab.key} className={`calendar-tab${tab.active ? " is-active" : ""}`} aria-current={tab.active ? "page" : undefined}>
      <span className="calendar-tab-icon">{calendarTabIcon(tab.key)}</span><span className="calendar-tab-label">{tab.label}</span>
    </a>)}
  </nav>
}
