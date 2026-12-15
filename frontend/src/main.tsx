import { Component, StrictMode, type ErrorInfo, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { AdminRouter } from "./AdminRouter"
import type { AdminBootstrap } from "./types"
import "./styles.css"
import "./admin-design-system.css"
import "./admin-visual-system.css"

const mount = document.getElementById("admin-react-root")
const stateNode = document.getElementById("admin-react-bootstrap")

class AdminErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Admin page failed to render", error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <main className="admin-main" id="admin-main"><section className="state-panel state-error" role="alert"><div><h1>Не удалось открыть раздел</h1><p>Данные не изменены. Обновите страницу и повторите попытку.</p></div><button className="button button-secondary" type="button" onClick={() => window.location.reload()}>Повторить</button></section></main>
  }
}

if (mount && stateNode?.textContent) {
  try {
    const bootstrap = JSON.parse(stateNode.textContent) as AdminBootstrap
    createRoot(mount).render(
      <StrictMode>
        <AdminErrorBoundary><AdminRouter initialBootstrap={bootstrap} /></AdminErrorBoundary>
      </StrictMode>
    )
  } catch {
    const message = document.createElement("p")
    message.className = "react-bootstrap-error"
    message.setAttribute("role", "alert")
    message.textContent = "Не удалось открыть рабочее место. Обновите страницу."
    mount.replaceChildren(message)
  }
}
