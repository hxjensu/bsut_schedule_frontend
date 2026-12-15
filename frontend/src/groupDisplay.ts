/** Formats a group label as speciality + course + funding digit (for example, МТ-12). */
export function formatGroupLabel(
  value: string | null | undefined,
  course?: number | null,
  fundingBasis?: string | null
): string {
  const label = value?.trim() || ""
  if (!label) return ""

  const withoutCourseHint = label.replace(/\s*[·•]\s*\d+\s*курс$/iu, "").trim()
  const parsed = withoutCourseHint.match(/^(.*)-([1-9])(?:-)?([12])$/u)
  const explicitCourse = Number.isInteger(course) && Number(course) > 0 ? Number(course) : null
  const fundingDigit = fundingBasis?.trim() ? (fundingBasis === "paid" ? "2" : "1") : null

  if (parsed) {
    return `${parsed[1]}-${explicitCourse ?? parsed[2]}${fundingDigit ?? parsed[3]}`
  }

  if (explicitCourse && fundingDigit) {
    const base = withoutCourseHint.replace(new RegExp(`-${explicitCourse}$`, "u"), "").trim()
    return `${base}-${explicitCourse}${fundingDigit}`
  }

  return withoutCourseHint
}

/** Formats comma-separated group labels used by notices and summary rows. */
export function formatGroupList(value: string | null | undefined): string {
  return (value || "").split(/,\s*/u).map((label) => formatGroupLabel(label)).join(", ")
}
