export function normalizeText(value: string): string {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/ё/g, "е")
    .replace(/Ё/g, "Е")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.:;]+$/g, "")
    .trim()
}

export function excerpt(value: string, max = 180): string {
  const clean = value.replace(/\s+/g, " ").trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max - 1).trimEnd()}…`
}

export function wordCount(value: string): number {
  const trimmed = value.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).length
}

const FIGURE_CAPTION = /^\s*(рисунок|рис\.)\s*(\d+)/i
const TABLE_CAPTION = /^\s*(таблица|табл\.)\s*(\d+)/i

export function figureCaptionNumber(value: string): number | undefined {
  const match = value.match(FIGURE_CAPTION)
  return match ? Number(match[2]) : undefined
}

export function tableCaptionNumber(value: string): number | undefined {
  const match = value.match(TABLE_CAPTION)
  return match ? Number(match[2]) : undefined
}

export function hasCaptionDash(value: string): boolean {
  return /^\s*(рисунок|рис\.|таблица|табл\.)\s*\d+\s*[—–-]\s+\S/i.test(value)
}

export function usesEmDash(value: string): boolean {
  return /^\s*(рисунок|рис\.|таблица|табл\.)\s*\d+\s*—\s+\S/i.test(value)
}

export function titleEquals(text: string, titles: string[]): boolean {
  const normalized = normalizeText(text)
  if (!normalized || normalized.length > 120) return false
  return titles.some((title) => {
    const expected = normalizeText(title)
    return normalized === expected || normalized.startsWith(`${expected} `)
  })
}

export function isAppendixTitle(text: string): boolean {
  return normalizeText(text).startsWith("приложение")
}

const STRUCTURAL = [
  "содержание",
  "оглавление",
  "введение",
  "заключение",
  "реферат",
  "список использованных источников",
  "список литературы",
  "библиографический список",
  "библиография",
  "приложение",
  "определения, обозначения и сокращения",
  "термины и определения",
  "обозначения и сокращения",
]

export function isStructuralTitle(text: string): boolean {
  const normalized = normalizeText(text)
  if (!normalized || normalized.length > 90) return false
  if (normalized.startsWith("приложение")) return true
  return STRUCTURAL.includes(normalized)
}

export function fontKey(name: string): string {
  return name.toLowerCase().replace(/[\s_\-]+/g, "")
}

export function fontAllowed(actual: string | undefined, allowed: string[]): boolean {
  if (!actual) return false
  const key = fontKey(actual)
  return allowed.some((font) => {
    const expected = fontKey(font)
    return key === expected || key.includes(expected)
  })
}

export function isBlackColor(color: string | undefined): boolean {
  if (!color || color === "auto") return true
  const value = color.toLowerCase().replace(/^#/, "")
  return value === "000000" || value === "0" || value === "00000000"
}

export function citationCount(text: string): number {
  const matches = text.match(/\[\s*\d+/g)
  return matches ? matches.length : 0
}

export function sequenceProblems(numbers: number[]): string | undefined {
  if (numbers.length === 0) return undefined
  const issues: string[] = []
  if (numbers[0] !== 1) issues.push(`нумерация начинается с ${numbers[0]}, а не с 1`)
  const duplicates = numbers.filter((value, index) => numbers.indexOf(value) !== index)
  if (duplicates.length > 0) {
    issues.push(`повторяются номера: ${[...new Set(duplicates)].join(", ")}`)
  }
  for (let index = 1; index < numbers.length; index += 1) {
    if (numbers[index] !== numbers[index - 1] + 1 && numbers[index] !== numbers[index - 1]) {
      issues.push(`после ${numbers[index - 1]} идёт ${numbers[index]}`)
      break
    }
  }
  return issues.length > 0 ? issues.join("; ") : undefined
}
