import type { Issue } from "./types"

export function scoreIssues(issues: Issue[]): number {
  let score = 100
  for (const issue of issues) {
    if (issue.severity === "error") score -= Math.min(28, 12 + Math.min(issue.count, 6) * 2)
    else if (issue.severity === "warning") score -= Math.min(12, 4 + Math.min(issue.count, 4))
  }
  return Math.max(0, Math.round(score))
}

export function readiness(issues: Issue[], score: number): string {
  const errors = issues.filter((issue) => issue.severity === "error").length
  const warnings = issues.filter((issue) => issue.severity === "warning").length
  if (errors === 0 && warnings === 0) return "По этому профилю замечаний нет"
  if (errors === 0) return "Грубых расхождений нет, остались замечания"
  if (score >= 70) return "Есть ошибки оформления, их лучше убрать до сдачи"
  return "Оформление заметно расходится с профилем"
}
