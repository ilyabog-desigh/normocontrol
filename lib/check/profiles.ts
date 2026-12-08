import type { Profile } from "./types"

const sharedPage = {
  widthMm: 210,
  heightMm: 297,
  marginTopMm: 20,
  marginRightMm: 15,
  marginBottomMm: 20,
  marginLeftMm: 30,
  toleranceMm: 1,
}

const sharedBody = {
  fonts: ["Times New Roman"],
  fontSizePt: 14,
  lineSpacing: 1.5,
  lineTolerance: 0.08,
  firstLineIndentMm: 12.5,
  alignment: "both" as const,
  spacingBeforePt: 0,
  spacingAfterPt: 0,
  spacingTolerancePt: 2,
}

const sharedHygiene = {
  doubleSpaces: true,
  straightQuotes: true,
  spacedHyphen: true,
  emptyParagraphs: true,
  manualLists: true,
  spaceBeforePunctuation: true,
}

export const KAFEDRA_PROFILE: Profile = {
  id: "kafedra",
  name: "Типовая методичка кафедры",
  description:
    "Распространённый набор требований технической кафедры: А4, поля 30/15/20/20 мм, Times New Roman 14 пт, интервал 1,5, абзац 1,25 см, выравнивание по ширине. Числа совпадают с ГОСТ 7.32-2017, заголовки читаются мягче: без обязательного верхнего регистра.",
  builtin: true,
  page: sharedPage,
  body: sharedBody,
  headings: {
    requireStyles: true,
    forbidTrailingPeriod: true,
    bold: true,
    structuralUppercase: false,
  },
  tables: { allowedFontSizesPt: [14, 12] },
  captions: { requireEmDash: true },
  structure: {
    requireToc: true,
    tocTitles: ["содержание", "оглавление"],
    requirePageNumbers: true,
    requireBibliography: true,
    bibliographyTitles: [
      "список использованных источников",
      "список литературы",
      "библиографический список",
      "библиография",
    ],
    requireIntroduction: true,
    requireConclusion: true,
    requireCitations: true,
  },
  hygiene: sharedHygiene,
  estimateMinutesManual: 25,
}

export const GOST_PROFILE: Profile = {
  id: "gost-732",
  name: "ГОСТ 7.32-2017",
  description:
    "Отчёт о НИР: те же поля, кегль и интервал, что у типовой методички. Структурные заголовки (содержание, введение, заключение, список источников) ожидаются прописными. Это ориентир, а не подпись под стандартом: перед защитой сверьте профиль с методичкой выпускающей кафедры.",
  builtin: true,
  page: sharedPage,
  body: sharedBody,
  headings: {
    requireStyles: true,
    forbidTrailingPeriod: true,
    bold: true,
    structuralUppercase: true,
  },
  tables: { allowedFontSizesPt: [14, 12] },
  captions: { requireEmDash: true },
  structure: {
    requireToc: true,
    tocTitles: ["содержание"],
    requirePageNumbers: true,
    requireBibliography: true,
    bibliographyTitles: ["список использованных источников"],
    requireIntroduction: true,
    requireConclusion: true,
    requireCitations: true,
  },
  hygiene: sharedHygiene,
  estimateMinutesManual: 25,
}

export const BUILTIN_PROFILES: Profile[] = [KAFEDRA_PROFILE, GOST_PROFILE]

export const DEFAULT_PROFILE_ID = KAFEDRA_PROFILE.id

export function profileById(id: string, custom: Profile[] = []): Profile | undefined {
  return [...BUILTIN_PROFILES, ...custom].find((profile) => profile.id === id)
}

export function cloneProfile(profile: Profile, name?: string): Profile {
  return {
    ...structuredClone(profile),
    id: `profil-${Math.random().toString(36).slice(2, 8)}`,
    name: name ?? `Копия — ${profile.name}`,
    builtin: false,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

function str(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback
}

function strList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback
  const items = value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
  return items.length > 0 ? items.map((item) => item.trim()) : fallback
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback
}

/** Accepts a downloaded profile and a slightly messy JSON object. Built-in ids stay copies. */
export function sanitizeProfile(input: unknown): Profile | null {
  if (!isRecord(input)) return null
  const base = KAFEDRA_PROFILE
  const page = isRecord(input.page) ? input.page : {}
  const body = isRecord(input.body) ? input.body : {}
  const headings = isRecord(input.headings) ? input.headings : {}
  const tables = isRecord(input.tables) ? input.tables : {}
  const captions = isRecord(input.captions) ? input.captions : {}
  const structure = isRecord(input.structure) ? input.structure : {}
  const hygiene = isRecord(input.hygiene) ? input.hygiene : {}
  const alignment = body.alignment === "left" || body.alignment === "both" ? body.alignment : base.body.alignment
  const sizes = Array.isArray(tables.allowedFontSizesPt)
    ? tables.allowedFontSizesPt.filter((item): item is number => typeof item === "number" && item > 0)
    : []

  const requestedId = typeof input.id === "string" ? input.id.trim() : ""
  const id =
    requestedId && !BUILTIN_PROFILES.some((profile) => profile.id === requestedId)
      ? requestedId.slice(0, 40)
      : `profil-${Math.random().toString(36).slice(2, 8)}`

  return {
    id,
    name: str(input.name, "Загруженный профиль").slice(0, 80),
    description: str(input.description, "Профиль, загруженный из JSON.").slice(0, 500),
    builtin: false,
    page: {
      widthMm: num(page.widthMm, base.page.widthMm),
      heightMm: num(page.heightMm, base.page.heightMm),
      marginTopMm: num(page.marginTopMm, base.page.marginTopMm),
      marginRightMm: num(page.marginRightMm, base.page.marginRightMm),
      marginBottomMm: num(page.marginBottomMm, base.page.marginBottomMm),
      marginLeftMm: num(page.marginLeftMm, base.page.marginLeftMm),
      toleranceMm: num(page.toleranceMm, base.page.toleranceMm),
    },
    body: {
      fonts: strList(body.fonts, base.body.fonts),
      fontSizePt: num(body.fontSizePt, base.body.fontSizePt),
      lineSpacing: num(body.lineSpacing, base.body.lineSpacing),
      lineTolerance: num(body.lineTolerance, base.body.lineTolerance),
      firstLineIndentMm: num(body.firstLineIndentMm, base.body.firstLineIndentMm),
      alignment,
      spacingBeforePt: num(body.spacingBeforePt, base.body.spacingBeforePt),
      spacingAfterPt: num(body.spacingAfterPt, base.body.spacingAfterPt),
      spacingTolerancePt: num(body.spacingTolerancePt, base.body.spacingTolerancePt),
    },
    headings: {
      requireStyles: flag(headings.requireStyles, base.headings.requireStyles),
      forbidTrailingPeriod: flag(headings.forbidTrailingPeriod, base.headings.forbidTrailingPeriod),
      bold: flag(headings.bold, base.headings.bold),
      structuralUppercase: flag(headings.structuralUppercase, base.headings.structuralUppercase),
    },
    tables: {
      allowedFontSizesPt: sizes.length > 0 ? sizes : base.tables.allowedFontSizesPt,
    },
    captions: {
      requireEmDash: flag(captions.requireEmDash, base.captions.requireEmDash),
    },
    structure: {
      requireToc: flag(structure.requireToc, base.structure.requireToc),
      tocTitles: strList(structure.tocTitles, base.structure.tocTitles),
      requirePageNumbers: flag(structure.requirePageNumbers, base.structure.requirePageNumbers),
      requireBibliography: flag(structure.requireBibliography, base.structure.requireBibliography),
      bibliographyTitles: strList(structure.bibliographyTitles, base.structure.bibliographyTitles),
      requireIntroduction: flag(structure.requireIntroduction, base.structure.requireIntroduction),
      requireConclusion: flag(structure.requireConclusion, base.structure.requireConclusion),
      requireCitations: flag(structure.requireCitations, base.structure.requireCitations),
    },
    hygiene: {
      doubleSpaces: flag(hygiene.doubleSpaces, base.hygiene.doubleSpaces),
      straightQuotes: flag(hygiene.straightQuotes, base.hygiene.straightQuotes),
      spacedHyphen: flag(hygiene.spacedHyphen, base.hygiene.spacedHyphen),
      emptyParagraphs: flag(hygiene.emptyParagraphs, base.hygiene.emptyParagraphs),
      manualLists: flag(hygiene.manualLists, base.hygiene.manualLists),
      spaceBeforePunctuation: flag(
        hygiene.spaceBeforePunctuation,
        base.hygiene.spaceBeforePunctuation,
      ),
    },
    estimateMinutesManual: Math.max(1, Math.round(num(input.estimateMinutesManual, base.estimateMinutesManual))),
  }
}
