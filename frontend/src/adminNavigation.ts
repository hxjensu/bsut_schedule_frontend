import { useEffect, useState } from "react"

export type AdminNavigationOptions = {
  scroll?: "top" | "preserve"
  replace?: boolean
}

export function useAdminNavigationBusy() {
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const finishNavigation = () => setBusy(false)
    window.addEventListener("admin:navigation-complete", finishNavigation)
    return () => window.removeEventListener("admin:navigation-complete", finishNavigation)
  }, [])
  return [busy, setBusy] as const
}

export function navigateAdmin(href: string, options: AdminNavigationOptions = {}) {
  const url = new URL(href, window.location.href)
  if (url.origin !== window.location.origin || !["http:", "https:"].includes(url.protocol)) {
    window.location.assign(url.href)
    return
  }

  window.dispatchEvent(new CustomEvent("admin:navigate", {
    detail: {
      href: `${url.pathname}${url.search}${url.hash}`,
      scroll: options.scroll || "preserve",
      replace: options.replace || false
    }
  }))
}
