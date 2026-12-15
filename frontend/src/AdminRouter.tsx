import { useEffect, useState } from "react"
import { AdminApp } from "./App"
import type { AdminBootstrap } from "./types"

type ScrollSection = { className: string; index: number; top: number; left: number }
type ScrollSnapshot = { top: number; left: number; sections: ScrollSection[] }
type HistoryState = { [key: string]: unknown; adminReact?: boolean; adminScroll?: ScrollSnapshot }

function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value))
}

function isAdminBootstrap(value: unknown): value is AdminBootstrap {
  return object(value) && typeof value.page === "string" && Array.isArray(value.navigation) && object(value.account)
}

function historyState(): HistoryState {
  return object(window.history.state) ? window.history.state : {}
}

function captureScroll(): ScrollSnapshot {
  const indexes = new Map<string, number>()
  const sections: ScrollSection[] = []
  document.querySelectorAll<HTMLElement>(".admin-main [class]").forEach((element) => {
    const className = element.className.toString()
    const index = indexes.get(className) || 0
    indexes.set(className, index + 1)
    if (element.scrollHeight <= element.clientHeight + 1 && element.scrollWidth <= element.clientWidth + 1) return
    sections.push({ className, index, top: element.scrollTop, left: element.scrollLeft })
  })
  return { top: window.scrollY, left: window.scrollX, sections }
}

function restoreScroll(snapshot?: ScrollSnapshot) {
  if (!snapshot) return
  window.scrollTo({ top: snapshot.top, left: snapshot.left, behavior: "instant" })
  const indexes = new Map<string, number>()
  document.querySelectorAll<HTMLElement>(".admin-main [class]").forEach((element) => {
    const className = element.className.toString()
    const index = indexes.get(className) || 0
    indexes.set(className, index + 1)
    const saved = snapshot.sections.find((section) => section.className === className && section.index === index)
    if (saved) element.scrollTo({ top: saved.top, left: saved.left, behavior: "instant" })
  })
}

function parseBootstrap(html: string): AdminBootstrap | null {
  const page = new DOMParser().parseFromString(html, "text/html")
  const state = page.getElementById("admin-react-bootstrap")
  if (!state?.textContent) return null
  try {
    const value: unknown = JSON.parse(state.textContent)
    return isAdminBootstrap(value) ? value : null
  } catch {
    return null
  }
}

export function AdminRouter({ initialBootstrap }: { initialBootstrap: AdminBootstrap }) {
  const [bootstrap, setBootstrap] = useState(initialBootstrap)
  const [pending, setPending] = useState(false)
  const [navigationLabel, setNavigationLabel] = useState("Загружаем раздел")
  const [navigationError, setNavigationError] = useState("")

  useEffect(() => {
    let disposed = false
    let scrollTimer = 0
    let navigationSequence = 0
    let activeController: AbortController | null = null

    const load = async (url: URL, options: { method?: string; body?: FormData; history?: "push" | "replace" | "none"; scroll?: "top" | ScrollSnapshot; refresh?: boolean } = {}) => {
      const requestSequence = ++navigationSequence
      const currentPageUrl = new URL(window.location.href)
      activeController?.abort()
      const controller = new AbortController()
      activeController = controller
      let timedOut = false
      const timeoutId = window.setTimeout(() => {
        timedOut = true
        controller.abort()
      }, 45_000)
      if (scrollTimer) window.clearTimeout(scrollTimer)
      scrollTimer = 0
      setPending(true)
      setNavigationLabel((options.method || "GET").toUpperCase() === "POST" ? "Сохраняем изменения" : "Загружаем данные")
      setNavigationError("")
      const method = options.method || "GET"
      let completedContext: unknown = null
      let completedFeedback: unknown = null
      const csrfToken = method === "GET" ? "" : document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
      try {
        const response = await fetch(url, {
          method,
          body: method === "GET" ? undefined : options.body,
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
          headers: { Accept: "text/html", ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}) }
        })
        if (disposed || requestSequence !== navigationSequence) return
        const responseUrl = new URL(response.url || url.href, window.location.href)
        if (responseUrl.origin !== window.location.origin) {
          window.location.assign(responseUrl.href)
          return
        }
        const next = parseBootstrap(await response.text())
        if (!next) {
          // A same-screen response may have a canonicalized query string or a
          // transient server error. Keep the current React view mounted so its
          // local filters, panel state, and scroll position are not discarded.
          // Admin endpoints should never force a browser navigation just
          // because an unexpected/empty HTML response omitted the bootstrap.
          // Keeping the current screen also preserves unsaved UI preferences
          // and lets the user retry without losing their place.
          if (/^\/admin(?:\/|$)/.test(responseUrl.pathname)) {
            setPending(false)
            setNavigationError(options.refresh
              ? "Не удалось обновить расписание. Текущий экран сохранён; проверьте данные перед следующими изменениями."
              : "Не удалось загрузить данные. Текущий экран сохранён, попробуйте ещё раз.")
            return
          }
          window.location.assign(responseUrl.href)
          return
        }
        if (disposed || requestSequence !== navigationSequence) return

        // Validation responses can render the current page directly from a
        // POST-only endpoint (for example /admin/operations/periods). Keep the
        // original GET URL in history unless the server redirected the write.
        const historyUrl = method !== "GET" && !response.redirected ? currentPageUrl : responseUrl
        const currentState = historyState()
        if (options.history === "push") {
          window.history.replaceState({ ...currentState, adminReact: true, adminScroll: captureScroll() }, "")
          window.history.pushState({ adminReact: true, adminScroll: options.scroll === "top" ? { top: 0, left: 0, sections: [] } : options.scroll }, "", `${historyUrl.pathname}${historyUrl.search}${historyUrl.hash}`)
        } else if (options.history === "replace") {
          window.history.replaceState({ ...currentState, adminReact: true }, "", `${historyUrl.pathname}${historyUrl.search}${historyUrl.hash}`)
        }

        completedContext = "context" in next ? next.context : null
        completedFeedback = "feedback" in next ? next.feedback : null
        setBootstrap(next)
        setPending(false)
        if (options.refresh) {
          try { sessionStorage.removeItem("admin.schedule-view.v1") } catch { /* Storage may be unavailable. */ }
        }
        requestAnimationFrame(() => {
          if (disposed || requestSequence !== navigationSequence) return
          if (options.scroll === "top") {
            window.scrollTo({ top: 0, left: 0, behavior: "instant" })
            document.getElementById("admin-main")?.focus({ preventScroll: true })
          } else {
            restoreScroll(options.scroll)
          }
        })
      } catch {
        if (disposed || requestSequence !== navigationSequence) return
        if (method === "GET") {
          setPending(false)
          setNavigationError(timedOut
            ? "Загрузка заняла слишком много времени. Текущий экран сохранён, попробуйте ещё раз."
            : options.refresh
              ? "Не удалось обновить расписание. Проверьте его перед следующими изменениями."
              : "Не удалось загрузить данные. Текущий экран сохранён, попробуйте ещё раз.")
        } else {
          setPending(false)
          setNavigationError(timedOut
            ? "Ответ занял слишком много времени. Проверьте, сохранились ли изменения, прежде чем отправлять форму повторно."
            : "Не удалось получить ответ сервера. Проверьте, сохранились ли изменения, прежде чем отправлять форму повторно.")
        }
      } finally {
        window.clearTimeout(timeoutId)
        if (activeController === controller) activeController = null
        if (!disposed && requestSequence === navigationSequence) {
          window.dispatchEvent(new CustomEvent("admin:navigation-complete", { detail: { context: completedContext, feedback: completedFeedback } }))
        }
      }
    }

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (!(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>("a[href]")
      if (!link || link.hasAttribute("download") || link.hasAttribute("data-native-navigation") || (link.target && link.target !== "_self")) return
      const destination = new URL(link.href, window.location.href)
      if (!(["http:", "https:"].includes(destination.protocol)) || destination.origin !== window.location.origin) return
      if (destination.pathname === window.location.pathname && destination.search === window.location.search && destination.hash) return
      event.preventDefault()
      void load(destination, { history: "push", scroll: "top" })
    }

    const onSubmit = (event: SubmitEvent) => {
      if (event.defaultPrevented || !(event.target instanceof HTMLFormElement)) return
      const form = event.target
      const submitter = event.submitter instanceof HTMLElement ? event.submitter : null
      const target = submitter?.getAttribute("formtarget") || form.target
      if (target && target !== "_self") return
      if (form.hasAttribute("data-native-navigation")) return

      const method = (submitter?.getAttribute("formmethod") || form.method || "get").toUpperCase()
      if (method !== "GET" && method !== "POST") return
      const action = submitter?.getAttribute("formaction") || form.action || window.location.href
      const destination = new URL(action, window.location.href)
      if (destination.origin !== window.location.origin) return

      const formData = submitter ? new FormData(form, submitter) : new FormData(form)
      if (method === "GET") {
        formData.forEach((value, key) => {
          if (typeof value === "string") destination.searchParams.append(key, value)
        })
      }
      event.preventDefault()
      const active = document.activeElement
      const focusName = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement ? active.name : ""
      const focusId = active instanceof HTMLElement ? active.id : ""
      const scroll = captureScroll()
      void load(destination, {
        method,
        body: method === "POST" ? formData : undefined,
        history: "push",
        scroll
      }).then(() => {
        if (focusName || focusId) requestAnimationFrame(() => {
          const candidates = document.querySelectorAll<HTMLElement>(".admin-main [name], .admin-main [id]")
          const target = Array.from(candidates).find((element) => (focusId && element.id === focusId) || (focusName && element.getAttribute("name") === focusName))
          target?.focus({ preventScroll: true })
        })
        else if (method === "POST") requestAnimationFrame(() => document.getElementById("admin-main")?.focus({ preventScroll: true }))
      })
    }

    const onPopState = (event: PopStateEvent) => {
      void load(new URL(window.location.href), { history: "none", scroll: object(event.state) ? event.state.adminScroll as ScrollSnapshot | undefined : undefined })
    }
    const onAdminNavigate = (event: Event) => {
      const detail = (event as CustomEvent<{ href?: unknown; scroll?: unknown; replace?: unknown; refresh?: unknown; preserveFocus?: unknown; onComplete?: unknown }>).detail
      if (!detail || typeof detail.href !== "string") return
      const destination = new URL(detail.href, window.location.href)
      if (destination.origin !== window.location.origin) {
        window.location.assign(destination.href)
        return
      }
      if (!detail.refresh && destination.pathname === window.location.pathname && destination.search === window.location.search && destination.hash === window.location.hash) return

      const active = document.activeElement
      const focusName = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement ? active.name : ""
      const focusId = active instanceof HTMLElement ? active.id : ""
      const scroll = detail.scroll === "top" ? "top" : captureScroll()
      void load(destination, { history: detail.refresh ? "none" : detail.replace ? "replace" : "push", scroll, refresh: detail.refresh === true }).then(() => {
        requestAnimationFrame(() => {
          if (typeof detail.onComplete === "function") detail.onComplete()
          if (detail.preserveFocus) return
          if (!focusName && !focusId) {
            document.getElementById("admin-main")?.focus({ preventScroll: true })
            return
          }
          const candidates = document.querySelectorAll<HTMLElement>(".admin-main [name], .admin-main [id]")
          const target = Array.from(candidates).find((element) => (focusId && element.id === focusId) || (focusName && element.getAttribute("name") === focusName))
          target?.focus({ preventScroll: true })
        })
      })
    }
    const saveScroll = () => {
      if (scrollTimer) window.clearTimeout(scrollTimer)
      scrollTimer = window.setTimeout(() => {
        scrollTimer = 0
        window.history.replaceState({ ...historyState(), adminReact: true, adminScroll: captureScroll() }, "")
      }, 120)
    }

    window.history.scrollRestoration = "manual"
    window.history.replaceState({ ...historyState(), adminReact: true, adminScroll: captureScroll() }, "")
    document.addEventListener("click", onClick)
    document.addEventListener("submit", onSubmit)
    document.addEventListener("scroll", saveScroll, true)
    window.addEventListener("popstate", onPopState)
    window.addEventListener("admin:navigate", onAdminNavigate)
    return () => {
      disposed = true
      activeController?.abort()
      activeController = null
      if (scrollTimer) window.clearTimeout(scrollTimer)
      document.removeEventListener("click", onClick)
      document.removeEventListener("submit", onSubmit)
      document.removeEventListener("scroll", saveScroll, true)
      window.removeEventListener("popstate", onPopState)
      window.removeEventListener("admin:navigate", onAdminNavigate)
    }
  }, [])

  // Query changes on a page (such as selecting a group) replace its data
  // without remounting the whole view. Different page types switch naturally.
  return <AdminApp key={`${bootstrap.page}:${window.location.pathname}`} bootstrap={bootstrap} isNavigating={pending} navigationLabel={navigationLabel} navigationError={navigationError} />
}
