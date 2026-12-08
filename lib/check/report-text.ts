import { readiness } from "./score"
import type { CheckResult } from "./types"
import { formatMm } from "./units"

const severityLabel = { error: "Ошибка", warning: "Предупреждение", note: "Заметка" }

export function reportToText(result: CheckResult): string {
  const lines: string[] = []
  lines.push("Нормоконтроль. Отчёт о проверке оформления")
  lines.push(`Файл: ${result.fileName}`)
  lines.push(`Профиль: ${result.profile.name}`)
  lines.push(`Оценка: ${result.score} из 100. ${readiness(result.issues, result.score)}`)
  lines.push(`Проверка заняла ${result.durationMs} мс. Ориентир ручной проверки по профилю: около ${result.profile.estimateMinutesManual} мин.`)
  lines.push("")
  lines.push(`Слов: ${result.summary.wordCount}. Абзацев: ${result.summary.paragraphCount}.`)
  if (result.summary.marginsMm) {
    const margins = result.summary.marginsMm
    lines.push(
      `Поля, мм: левое ${formatMm(margins.left)}, правое ${formatMm(margins.right)}, верхнее ${formatMm(margins.top)}, нижнее ${formatMm(margins.bottom)}.`,
    )
  }
  if (result.summary.fonts.length > 0) {
    lines.push(
      `Шрифты: ${result.summary.fonts
        .slice(0, 6)
        .map((font) => `${font.name} (${Math.round(font.share * 100)}%)`)
        .join(", ")}.`,
    )
  }
  lines.push("")
  lines.push("Состав")
  lines.push(`Содержание: ${yes(result.structure.hasToc)}`)
  lines.push(`Введение: ${yes(result.structure.hasIntroduction)}`)
  lines.push(`Заключение: ${yes(result.structure.hasConclusion)}`)
  lines.push(
    `Список источников: ${result.structure.bibliographyHeading ? `${result.structure.bibliographyHeading}, записей ${result.structure.bibliographyCount}` : "нет"}`,
  )
  lines.push(`Ссылки в тексте: ${result.structure.citationCount}`)
  lines.push(`Рисунки: ${result.structure.drawingCount}, подписи ${result.structure.figureNumbers.join(", ") || "нет"}`)
  lines.push(`Таблицы: ${result.structure.tableCount}, подписи ${result.structure.tableNumbers.join(", ") || "нет"}`)
  lines.push("")
  if (result.issues.length === 0) {
    lines.push("Замечаний нет.")
  } else {
    lines.push("Замечания")
    for (const issue of result.issues) {
      lines.push("")
      lines.push(`${severityLabel[issue.severity]}. ${issue.title}${issue.count > 1 ? ` (${issue.count})` : ""}`)
      lines.push(issue.detail)
      if (issue.expected) lines.push(`Ожидалось: ${issue.expected}`)
      if (issue.actual) lines.push(`В файле: ${issue.actual}`)
      lines.push(`Что сделать: ${issue.recommendation}`)
      for (const example of issue.examples) {
        lines.push(`  Абзац ${example.paragraph}: ${example.excerpt}`)
      }
    }
  }
  lines.push("")
  lines.push("Что совпало с профилем")
  for (const item of result.passed) lines.push(`- ${item.title}`)
  lines.push("")
  lines.push("Сервис читает стили DOCX и не заменяет решение нормоконтролёра. Вёрстка PDF, формулы и смысл текста остаются за человеком.")
  return lines.join("\n")
}

function yes(value: boolean): string {
  return value ? "есть" : "нет"
}
