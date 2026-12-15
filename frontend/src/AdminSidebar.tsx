import { useState } from "react"
import {
  Activity, ArrowLeftRight, Bell, BookOpen, CalendarDays, CalendarRange,
  ChartNoAxesColumn, ClipboardList, FileSpreadsheet, GraduationCap, School,
  Layers3, LogOut, PanelLeftClose, PanelLeftOpen, Search, Settings2, Users
} from "lucide-react"
import type { AdminBootstrap, AdminNavItem } from "./types"

const primaryKeys = ["schedule", "workload", "teachers", "resources", "excel_imports", "observability"]
const primaryGroups = [
  { label: "Планирование", keys: ["schedule", "workload", "teachers"] },
  { label: "Данные", keys: ["resources", "excel_imports"] },
  { label: "Система", keys: ["observability"] }
]
const icons = {
  schedule: CalendarDays,
  workload: ChartNoAxesColumn,
  teachers: Users,
  resources: BookOpen,
  excel_imports: FileSpreadsheet,
  observability: Activity,
  calendar: CalendarRange,
  transfers: ArrowLeftRight,
  accounts: GraduationCap,
  teacher_cabinet: School,
  notice: Bell,
  overview: Layers3,
  periods: ClipboardList
} as const

export function AdminNavIcon({ itemKey, size = 18 }: { itemKey: string; size?: number }) {
  const Icon = icons[itemKey as keyof typeof icons] || Settings2
  return <Icon aria-hidden="true" size={size} strokeWidth={1.8} />
}

type AdminSidebarProps = {
  bootstrap: AdminBootstrap
  activeKey: string
  collapsed: boolean
  onToggleCollapse: () => void
}

export function AdminSidebar({ bootstrap, activeKey, collapsed, onToggleCollapse }: AdminSidebarProps) {
  const [query, setQuery] = useState("")
  const primary = primaryKeys.flatMap((key) => bootstrap.navigation.filter((item) => item.key === key))
  const secondary = bootstrap.navigation.filter((item) => !primaryKeys.includes(item.key))
  const normalizedQuery = query.trim().toLocaleLowerCase("ru")
  const matches = normalizedQuery
    ? bootstrap.navigation.filter((item) => item.label.toLocaleLowerCase("ru").includes(normalizedQuery))
    : []
  const csrfToken = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""

  return (
    <aside className="side-rail" aria-label="Навигация администратора">
      <div className="side-rail-header">
        <span className="side-rail-emblem" aria-hidden="true"><CalendarRange size={21} strokeWidth={1.8} /></span>
        <button className="side-rail-toggle icon-button quiet-button" type="button" aria-label={collapsed ? "Развернуть боковую панель" : "Свернуть боковую панель"} aria-pressed={collapsed} aria-controls="admin-side-navigation" title={collapsed ? "Развернуть меню" : "Свернуть меню"} onClick={onToggleCollapse}>
          {collapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
        </button>
      </div>
      <label className="side-search">
        <span>Разделы</span>
        <span className="side-search__field"><Search size={16} aria-hidden="true" /><input type="search" placeholder="Поиск" value={query} onChange={(event) => setQuery(event.target.value)} /></span>
      </label>
      <div className="side-navigation-area" id="admin-side-navigation">
        {normalizedQuery ? <nav className="side-nav side-nav-results" aria-label="Найденные разделы">
          {matches.map((item) => <NavLink key={item.key} item={item} active={item.key === activeKey} />)}
          {matches.length === 0 && <p className="side-nav-empty" role="status">Разделы не найдены</p>}
        </nav> : <>
          {primaryGroups.map((group) => {
            const items = primary.filter((item) => group.keys.includes(item.key))
            return items.length > 0 ? <nav className="side-nav side-nav-group" aria-label={group.label} key={group.label}>
              {!collapsed && <p className="side-nav-label">{group.label}</p>}
              {items.map((item) => <NavLink key={item.key} item={item} active={item.key === activeKey} />)}
            </nav> : null
          })}
          {secondary.length > 0 && <nav className="side-nav side-nav-secondary" aria-label="Другие разделы">
            {!collapsed && <p className="side-nav-label">Другие разделы</p>}
            {secondary.map((item) => <NavLink key={item.key} item={item} active={item.key === activeKey} />)}
          </nav>}
        </>}
      </div>
      <div className="side-account">
        <span className="account-avatar" aria-hidden="true">{bootstrap.account.email.slice(0, 1).toLocaleUpperCase()}</span>
        <span className="account-copy"><strong>{bootstrap.account.email}</strong><small>{bootstrap.account.roleLabel}</small></span>
        <form action={bootstrap.urls.logout} method="post">
          <input type="hidden" name="_method" value="delete" />
          <input type="hidden" name="authenticity_token" value={csrfToken} />
          <button type="submit" className="icon-button quiet-button" aria-label="Выйти" title="Выйти"><LogOut size={17} aria-hidden="true" /></button>
        </form>
      </div>
    </aside>
  )
}

function NavLink({ item, active = false }: { item: AdminNavItem; active?: boolean }) {
  const icon = <AdminNavIcon itemKey={item.key} />
  if (!item.available) {
    return <span className="nav-item is-disabled" aria-disabled="true" aria-label={item.label} title={item.label}><span className="nav-icon">{icon}</span><span>{item.label}</span></span>
  }
  return <a href={item.path} className={`nav-item${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined} aria-label={item.label} title={item.label}>
    <span className="nav-icon">{icon}</span><span>{item.label}</span>
  </a>
}
