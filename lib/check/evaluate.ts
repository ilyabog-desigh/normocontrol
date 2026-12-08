import type {
  DocumentModel,
  Issue,
  Paragraph,
  PassedCheck,
  Profile,
  SectionInfo,
  StructureSummary,
} from "./types"
import {
  citationCount,
  excerpt,
  figureCaptionNumber,
  fontAllowed,
  isAppendixTitle,
  isBlackColor,
  isStructuralTitle,
  normalizeText,
  sequenceProblems,
  tableCaptionNumber,
  titleEquals,
  usesEmDash,
} from "./text"
import { formatMm, nearly, ptToTwip, twipToMm } from "./units"

type Prepared = {
  paragraphs: Paragraph[]
  structure: StructureSummary
  mainSection?: SectionInfo
}

export function evaluate(model: DocumentModel, profile: Profile): {
  issues: Issue[]
  passed: PassedCheck[]
  structure: StructureSummary
} {
  const prepared = prepare(model, profile)
  const issues: Issue[] = []
  const passed: PassedCheck[] = []

  const consider = (ruleId: string, title: string, issue: Issue | null, enabled = true) => {
    if (!enabled) return
    if (issue) issues.push(issue)
    else passed.push({ ruleId, title })
  }

  consider("page.size", "Формат А4", pageSize(prepared, profile))
  consider("page.orientation", "Книжная ориентация", pageOrientation(prepared))
  consider("page.margins", "Поля страницы", pageMargins(prepared, profile))
  consider(
    "page.numbers",
    "Нумерация страниц",
    pageNumbers(model, prepared, profile),
    profile.structure.requirePageNumbers,
  )
  consider("body.font", "Шрифт основного текста", bodyFont(prepared, profile))
  consider("body.size", "Кегль основного текста", bodySize(prepared, profile))
  consider("body.line-spacing", "Междустрочный интервал", lineSpacing(prepared, profile))
  consider("body.align", "Выравнивание по ширине", alignment(prepared, profile))
  consider("body.indent", "Абзацный отступ", indent(prepared, profile))
  consider("body.spacing-around", "Интервалы до и после абзаца", spacingAround(prepared, profile))
  consider("body.color", "Чёрный цвет текста", textColor(prepared))
  consider("body.underline", "Текст без подчёркивания", underline(prepared))
  consider("headings.period", "Точка в конце заголовка", headingPeriod(prepared, profile), profile.headings.forbidTrailingPeriod)
  consider("headings.bold", "Полужирные заголовки", headingBold(prepared, profile), profile.headings.bold)
  consider("headings.case", "Прописные структурные заголовки", headingCase(prepared, profile), profile.headings.structuralUppercase)
  consider("headings.styles", "Заголовки через стили", headingStyles(prepared, profile), profile.headings.requireStyles)
  consider("structure.toc", "Содержание", toc(prepared, profile), profile.structure.requireToc)
  consider("structure.introduction", "Введение", introduction(prepared), profile.structure.requireIntroduction)
  consider("structure.conclusion", "Заключение", conclusion(prepared), profile.structure.requireConclusion)
  consider("structure.bibliography", "Список источников", bibliography(prepared, profile), profile.structure.requireBibliography)
  consider("structure.citations", "Ссылки в тексте", citations(prepared), profile.structure.requireCitations && prepared.structure.bibliographyCount > 0)
  consider("captions.figures", "Подписи к рисункам", figureCaptions(model, prepared, profile))
  consider("captions.tables", "Подписи к таблицам", tableCaptions(model, prepared, profile))
  consider("captions.numbering", "Сквозная нумерация подписей", captionNumbering(prepared))
  consider("hygiene.double-spaces", "Двойные пробелы", doubleSpaces(prepared), profile.hygiene.doubleSpaces)
  consider("hygiene.quotes", "Кавычки-ёлочки", straightQuotes(prepared), profile.hygiene.straightQuotes)
  consider("hygiene.dash", "Тире вместо дефиса", spacedHyphen(prepared), profile.hygiene.spacedHyphen)
  consider("hygiene.punctuation", "Пробел перед знаком", spaceBeforePunctuation(prepared), profile.hygiene.spaceBeforePunctuation)
  consider("hygiene.empty", "Пустые абзацы подряд", emptyRuns(prepared), profile.hygiene.emptyParagraphs)
  consider("hygiene.lists", "Автоматические списки", manualLists(prepared), profile.hygiene.manualLists)
  consider("document.revisions", "Режим правки выключен", revisions(model))
  consider("document.comments", "Комментарии удалены", comments(model))

  const formula = formulas(model)
  if (formula) issues.push(formula)
  const length = shortDocument(model, prepared)
  if (length) issues.push(length)

  const order = { error: 0, warning: 1, note: 2 }
  issues.sort((a, b) => order[a.severity] - order[b.severity] || a.title.localeCompare(b.title, "ru"))
  return { issues, passed, structure: prepared.structure }
}

function prepare(model: DocumentModel, profile: Profile): Prepared {
  const paragraphs = model.paragraphs.map((paragraph) => ({
    ...paragraph,
    role: initialRole(paragraph, profile),
  }))
  applyTitleRegion(paragraphs, model.sections)
  applyBibliography(paragraphs, profile)

  const headings = paragraphs
    .filter((paragraph) => paragraph.role === "heading")
    .map((paragraph) => ({
      level: paragraph.headingLevel ?? 1,
      text: excerpt(paragraph.text, 120),
      paragraph: paragraph.index,
    }))
  const bibliographyHeading = paragraphs.find(
    (paragraph) => paragraph.role === "heading" && isBibliographyHeading(paragraph, profile),
  )
  const figureNumbers = paragraphs
    .filter((paragraph) => paragraph.role === "caption-figure")
    .map((paragraph) => figureCaptionNumber(paragraph.text))
    .filter((value): value is number => value != null)
  const tableNumbers = paragraphs
    .filter((paragraph) => paragraph.role === "caption-table")
    .map((paragraph) => tableCaptionNumber(paragraph.text))
    .filter((value): value is number => value != null)

  let citations = 0
  for (const paragraph of paragraphs) {
    if (paragraph.role === "bibliography" || paragraph.role === "toc") continue
    citations += citationCount(paragraph.text)
  }

  const mainSection = pickMainSection(model.sections)
  return {
    paragraphs,
    mainSection,
    structure: {
      titleDetected: paragraphs.some((paragraph) => paragraph.role === "title"),
      hasToc: hasToc(paragraphs, profile),
      hasIntroduction: paragraphs.some(
        (paragraph) => paragraph.role === "heading" && normalizeText(paragraph.text) === "введение",
      ),
      hasConclusion: paragraphs.some(
        (paragraph) => paragraph.role === "heading" && normalizeText(paragraph.text) === "заключение",
      ),
      bibliographyHeading: bibliographyHeading ? excerpt(bibliographyHeading.text, 80) : undefined,
      bibliographyCount: paragraphs.filter(
        (paragraph) => paragraph.role === "bibliography" && paragraph.text.trim().length > 15,
      ).length,
      citationCount: citations,
      figureNumbers,
      tableNumbers,
      drawingCount: paragraphs.filter((paragraph) => paragraph.hasDrawing).length,
      tableCount: model.flow.filter((item) => item.type === "table").length,
      headings,
    },
  }
}

function initialRole(paragraph: Paragraph, profile: Profile): Paragraph["role"] {
  if (paragraph.inTable) return "table-cell"
  const text = paragraph.text.trim()
  if (!text && paragraph.hasDrawing) return "drawing"
  if (!text) return "empty"
  if (figureCaptionNumber(text) != null) return "caption-figure"
  if (tableCaptionNumber(text) != null) return "caption-table"
  const tocStyle = /toc\s*\d|table of contents/i.test(`${paragraph.styleName ?? ""} ${paragraph.styleId ?? ""}`)
  if ((paragraph.inToc || tocStyle) && !titleEquals(text, profile.structure.tocTitles)) return "toc"
  if (
    paragraph.headingLevel != null ||
    isStructuralTitle(text) ||
    titleEquals(text, profile.structure.tocTitles) ||
    titleEquals(text, profile.structure.bibliographyTitles)
  ) {
    return "heading"
  }
  if (paragraph.props.numId != null && paragraph.props.numId > 0) return "list"
  return "body"
}

function applyTitleRegion(paragraphs: Paragraph[], sections: SectionInfo[]) {
  const firstBreak = paragraphs.findIndex((paragraph) => !paragraph.inTable && paragraph.hasPageBreak)
  if (firstBreak >= 0 && firstBreak <= 35) {
    for (let index = 0; index <= firstBreak; index += 1) markTitle(paragraphs[index])
  }
  const main = pickMainSection(sections)
  const first = sections[0]
  if (first && main && first !== main && first.paragraphCount < 40) {
    for (const paragraph of paragraphs) {
      if (paragraph.sectionIndex === first.index) markTitle(paragraph)
    }
  }
}

function markTitle(paragraph: Paragraph) {
  if (paragraph.role === "body" || paragraph.role === "list") paragraph.role = "title"
}

function applyBibliography(paragraphs: Paragraph[], profile: Profile) {
  let active = false
  for (const paragraph of paragraphs) {
    if (paragraph.role === "heading" && isBibliographyHeading(paragraph, profile)) {
      active = true
      continue
    }
    if (active && paragraph.role === "heading" && isAppendixTitle(paragraph.text)) {
      active = false
      continue
    }
    if (active && (paragraph.role === "body" || paragraph.role === "list")) paragraph.role = "bibliography"
  }
}

function isBibliographyHeading(paragraph: Paragraph, profile: Profile): boolean {
  return titleEquals(paragraph.text, profile.structure.bibliographyTitles)
}

function hasToc(paragraphs: Paragraph[], profile: Profile): boolean {
  if (paragraphs.some((paragraph) => paragraph.fields.some((field) => /\bTOC\b/.test(field)))) return true
  if (paragraphs.some((paragraph) => paragraph.role === "toc")) return true
  return paragraphs.some(
    (paragraph) =>
      (paragraph.role === "heading" || paragraph.role === "title") &&
      titleEquals(paragraph.text, profile.structure.tocTitles),
  )
}

function pickMainSection(sections: SectionInfo[]): SectionInfo | undefined {
  if (sections.length === 0) return undefined
  return sections.reduce((best, section) => (section.paragraphCount >= best.paragraphCount ? section : best))
}

function pageSize(prepared: Prepared, profile: Profile): Issue | null {
  const section = prepared.mainSection
  if (!section?.widthTwip || !section.heightTwip) {
    return issue({
      ruleId: "page.size",
      severity: "warning",
      title: "Не удалось прочитать формат страницы",
      detail: "В свойствах раздела нет размера страницы.",
      recommendation: "Поставьте формат А4 в «Макет → Размер».",
      count: 1,
    })
  }
  const width = twipToMm(section.widthTwip)
  const height = twipToMm(section.heightTwip)
  if (nearly(width, profile.page.widthMm, 2) && nearly(height, profile.page.heightMm, 2)) return null
  return issue({
    ruleId: "page.size",
    severity: "error",
    title: "Страница не А4",
    detail: "Основной раздел набран не на листе А4.",
    expected: `${profile.page.widthMm} × ${profile.page.heightMm} мм`,
    actual: `${formatMm(width)} × ${formatMm(height)} мм`,
    recommendation: "Выберите размер бумаги А4.",
    count: 1,
  })
}

function pageOrientation(prepared: Prepared): Issue | null {
  const section = prepared.mainSection
  if (!section || section.orient === "portrait") return null
  return issue({
    ruleId: "page.orientation",
    severity: "error",
    title: "Альбомная ориентация основного раздела",
    detail: "Текст ВКР печатают в книжной ориентации. Альбомный лист допустим только у отдельных приложений.",
    recommendation: "Поставьте книжную ориентацию для основного раздела.",
    count: 1,
  })
}

function pageMargins(prepared: Prepared, profile: Profile): Issue | null {
  const section = prepared.mainSection
  if (!section?.margins) {
    return issue({
      ruleId: "page.margins",
      severity: "error",
      title: "Поля не заданы",
      detail: "В основном разделе не найдены поля страницы.",
      recommendation: "Задайте поля в «Макет → Поля».",
      count: 1,
    })
  }
  const actual = {
    left: twipToMm(section.margins.left),
    right: twipToMm(section.margins.right),
    top: twipToMm(section.margins.top),
    bottom: twipToMm(section.margins.bottom),
  }
  const expected = {
    left: profile.page.marginLeftMm,
    right: profile.page.marginRightMm,
    top: profile.page.marginTopMm,
    bottom: profile.page.marginBottomMm,
  }
  const names = { left: "левое", right: "правое", top: "верхнее", bottom: "нижнее" } as const
  const wrong = (Object.keys(expected) as (keyof typeof expected)[]).filter(
    (side) => !nearly(actual[side], expected[side], profile.page.toleranceMm),
  )
  if (wrong.length === 0) return null
  return issue({
    ruleId: "page.margins",
    severity: "error",
    title: "Поля не совпадают с профилем",
    detail: `Расхождение: ${wrong.map((side) => names[side]).join(", ")}. Допуск профиля — ${formatMm(profile.page.toleranceMm)} мм.`,
    expected: `левое ${formatMm(expected.left)}, правое ${formatMm(expected.right)}, верхнее ${formatMm(expected.top)}, нижнее ${formatMm(expected.bottom)} мм`,
    actual: `левое ${formatMm(actual.left)}, правое ${formatMm(actual.right)}, верхнее ${formatMm(actual.top)}, нижнее ${formatMm(actual.bottom)} мм`,
    recommendation: "Исправьте поля в макете страницы, а не сдвигом абзацев пробелами.",
    count: wrong.length,
  })
}

function pageNumbers(model: DocumentModel, prepared: Prepared, profile: Profile): Issue | null {
  if (!profile.structure.requirePageNumbers) return null
  const section = prepared.mainSection
  const ids = new Set([...(section?.footerRelIds ?? []), ...(section?.headerRelIds ?? [])])
  const linked = model.footers.filter((footer) => ids.has(footer.relId))
  const pool = linked.length > 0 ? linked : model.footers
  if (pool.some((footer) => footer.hasPageField)) {
    const offCenter = pool.find((footer) => footer.hasPageField && footer.pageAlign && footer.pageAlign !== "center")
    if (!offCenter) return null
    return issue({
      ruleId: "page.numbers",
      severity: "warning",
      title: "Номер страницы не по центру",
      detail: "Поле PAGE есть, но абзац колонтитула выровнен не по центру.",
      expected: "по центру нижнего колонтитула",
      actual: offCenter.pageAlign === "left" ? "по левому краю" : offCenter.pageAlign === "right" ? "по правому краю" : "по ширине",
      recommendation: "Выровняйте абзац колонтитула по центру.",
      count: 1,
    })
  }
  if (pool.some((footer) => footer.hasPlainNumber)) {
    return issue({
      ruleId: "page.numbers",
      severity: "warning",
      title: "Номер страницы набран цифрой",
      detail: "В колонтитуле стоит обычное число. На следующих страницах оно не увеличится.",
      recommendation: "Вставьте поле номера страницы: «Вставка → Номер страницы», а не цифру вручную.",
      count: 1,
    })
  }
  return issue({
    ruleId: "page.numbers",
    severity: "error",
    title: "Нет нумерации страниц",
    detail: "В колонтитуле основного раздела нет поля PAGE.",
    recommendation: "Добавьте номер страницы по центру нижнего колонтитула. На титульном листе номер обычно скрывают отдельным колонтитулом первой страницы.",
    count: 1,
  })
}

function prose(paragraph: Paragraph): boolean {
  return (
    paragraph.role === "body" ||
    paragraph.role === "list" ||
    paragraph.role === "bibliography" ||
    paragraph.role === "heading" ||
    paragraph.role === "caption-figure" ||
    paragraph.role === "caption-table" ||
    paragraph.role === "title" ||
    paragraph.role === "table-cell"
  )
}

function bodyFont(prepared: Prepared, profile: Profile): Issue | null {
  const targets = prepared.paragraphs.filter((paragraph) => prose(paragraph) && paragraph.text.trim())
  const bad = targets.filter((paragraph) => !fontAllowed(paragraph.dominant.font, profile.body.fonts))
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "body.font",
    severity: "error",
    title: "Чужой шрифт",
    detail: `Профиль допускает: ${profile.body.fonts.join(", ")}.`,
    expected: profile.body.fonts.join(", "),
    actual: unique(bad.map((paragraph) => paragraph.dominant.font ?? "не задан")).join(", "),
    recommendation: "Выделите текст и поставьте шрифт профиля. Вставка из браузера часто приносит Calibri или другой шрифт поверх стиля.",
    matches: bad,
  })
}

function bodySize(prepared: Prepared, profile: Profile): Issue | null {
  const targets = prepared.paragraphs.filter((paragraph) => {
    if (!paragraph.text.trim() || paragraph.role === "title") return false
    return (
      paragraph.role === "body" ||
      paragraph.role === "list" ||
      paragraph.role === "bibliography" ||
      paragraph.role === "heading" ||
      paragraph.role === "caption-figure" ||
      paragraph.role === "caption-table" ||
      paragraph.role === "table-cell"
    )
  })
  const allowed = (paragraph: Paragraph) => {
    const size = paragraph.dominant.sizePt
    if (size == null) return false
    if (paragraph.role === "table-cell") {
      return profile.tables.allowedFontSizesPt.some((item) => nearly(size, item, 0.2))
    }
    return nearly(size, profile.body.fontSizePt, 0.2)
  }
  const bad = targets.filter((paragraph) => !allowed(paragraph))
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "body.size",
    severity: "error",
    title: "Кегль не совпадает с профилем",
    detail:
      paragraphNote(bad) +
      (bad.some((paragraph) => paragraph.role === "table-cell")
        ? ` В таблицах допущены ${profile.tables.allowedFontSizesPt.join(" или ")} пт.`
        : ""),
    expected: `${profile.body.fontSizePt} пт`,
    actual: unique(bad.map((paragraph) => (paragraph.dominant.sizePt == null ? "не задан" : `${paragraph.dominant.sizePt} пт`))).join(", "),
    recommendation: "Поставьте кегль профиля всему тексту, включая заголовки. Меньший кегль оставьте только в таблицах, если профиль это разрешает.",
    matches: bad,
  })
}

function lineSpacing(prepared: Prepared, profile: Profile): Issue | null {
  const targets = prepared.paragraphs.filter((paragraph) =>
    paragraph.role === "body" || paragraph.role === "list" || paragraph.role === "bibliography",
  )
  const bad = targets.filter((paragraph) => {
    const multiple = lineMultiple(paragraph, profile)
    return multiple == null || !nearly(multiple, profile.body.lineSpacing, profile.body.lineTolerance)
  })
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "body.line-spacing",
    severity: "error",
    title: "Междустрочный интервал не совпадает с профилем",
    detail: "Интервал считается по свойству абзаца, с учётом стиля.",
    expected: String(profile.body.lineSpacing).replace(".", ","),
    actual: unique(
      bad.map((paragraph) => {
        const multiple = lineMultiple(paragraph, profile)
        return multiple == null ? "не задан" : multiple.toFixed(2).replace(".", ",")
      }),
    ).join(", "),
    recommendation: "В диалоге «Абзац» поставьте множитель интервала из профиля и очистите точный интервал в пунктах, если он задан вместо множителя.",
    matches: bad,
  })
}

function alignment(prepared: Prepared, profile: Profile): Issue | null {
  const targets = prepared.paragraphs.filter((paragraph) => paragraph.role === "body")
  const bad = targets.filter((paragraph) => (paragraph.props.align ?? "left") !== profile.body.alignment)
  if (bad.length === 0) return null
  const label = profile.body.alignment === "both" ? "по ширине" : "по левому краю"
  return aggregate({
    ruleId: "body.align",
    severity: "error",
    title: "Выравнивание основного текста",
    detail: "Проверяются абзацы основного текста. Заголовки, подписи и титульный лист не обязаны совпадать с этим правилом.",
    expected: label,
    actual: unique(bad.map((paragraph) => alignLabel(paragraph.props.align ?? "left"))).join(", "),
    recommendation: `Выровняйте основной текст ${label}.`,
    matches: bad,
  })
}

function indent(prepared: Prepared, profile: Profile): Issue | null {
  const targets = prepared.paragraphs.filter((paragraph) => paragraph.role === "body")
  const bad = targets.filter(
    (paragraph) => !nearly(firstLineMm(paragraph), profile.body.firstLineIndentMm, profile.page.toleranceMm),
  )
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "body.indent",
    severity: "error",
    title: "Абзацный отступ не совпадает с профилем",
    detail: "Отступ первой строки читается из стиля и прямого формата. Красная строка пробелами не считается отступом.",
    expected: `${formatMm(profile.body.firstLineIndentMm)} мм`,
    actual: unique(bad.map((paragraph) => `${formatMm(firstLineMm(paragraph))} мм`)).join(", "),
    recommendation: "Задайте отступ первой строки в абзаце. Не набирайте красную строку пробелами или табуляцией.",
    matches: bad,
  })
}

function spacingAround(prepared: Prepared, profile: Profile): Issue | null {
  const targets = prepared.paragraphs.filter((paragraph) => paragraph.role === "body")
  const bad = targets.filter((paragraph) => {
    const spacing = paragraph.props.spacing
    const before = spacing?.before ?? 0
    const after = spacing?.after ?? 0
    const tolerance = ptToTwip(profile.body.spacingTolerancePt)
    return (
      spacing?.beforeAuto ||
      spacing?.afterAuto ||
      !nearly(before, ptToTwip(profile.body.spacingBeforePt), tolerance) ||
      !nearly(after, ptToTwip(profile.body.spacingAfterPt), tolerance)
    )
  })
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "body.spacing-around",
    severity: "warning",
    title: "Лишние интервалы до или после абзаца",
    detail: "У стиля «Обычный» в Word часто стоит интервал после 8 пт. На печати абзацы разъезжаются, хотя множитель 1,5 при этом может быть верным.",
    expected: `до ${profile.body.spacingBeforePt} пт, после ${profile.body.spacingAfterPt} пт`,
    recommendation: "В абзаце поставьте интервал до и после в 0 пт и снимите «авто».",
    matches: bad,
  })
}

function textColor(prepared: Prepared): Issue | null {
  const bad = prepared.paragraphs.filter(
    (paragraph) =>
      (paragraph.role === "body" || paragraph.role === "heading" || paragraph.role === "bibliography") &&
      !isBlackColor(paragraph.dominant.color),
  )
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "body.color",
    severity: "warning",
    title: "Цвет текста не чёрный",
    detail: "Цветные фрагменты обычно остаются после вставки ссылки или текста из браузера.",
    expected: "чёрный или «авто»",
    actual: unique(bad.map((paragraph) => paragraph.dominant.color ?? "авто")).join(", "),
    recommendation: "Поставьте цвет шрифта «Авто» или чёрный.",
    matches: bad,
  })
}

function underline(prepared: Prepared): Issue | null {
  const bad = prepared.paragraphs.filter(
    (paragraph) => paragraph.role === "body" && paragraph.dominant.underline,
  )
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "body.underline",
    severity: "warning",
    title: "Подчёркивание в основном тексте",
    detail: "Подчёркивание не заменяет курсив и не используется для выделения определений.",
    recommendation: "Снимите подчёркивание. Ссылки можно оставить синими только если методичка это прямо разрешает.",
    matches: bad,
  })
}

function headingPeriod(prepared: Prepared, profile: Profile): Issue | null {
  if (!profile.headings.forbidTrailingPeriod) return null
  const bad = prepared.paragraphs.filter(
    (paragraph) => paragraph.role === "heading" && /[.]$/.test(paragraph.text.trim()) && !/\.[A-ZА-ЯЁ]\.$/.test(paragraph.text.trim()),
  )
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "headings.period",
    severity: "warning",
    title: "В конце заголовка стоит точка",
    detail: "Заголовок раздела не заканчивают точкой.",
    recommendation: "Уберите точку в конце заголовка.",
    matches: bad,
  })
}

function headingBold(prepared: Prepared, profile: Profile): Issue | null {
  if (!profile.headings.bold) return null
  const bad = prepared.paragraphs.filter((paragraph) => paragraph.role === "heading" && paragraph.dominant.bold !== true && paragraph.text.trim())
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "headings.bold",
    severity: "warning",
    title: "Заголовок не полужирный",
    detail: "По профилю заголовки выделяют полужирным.",
    recommendation: "Включите полужирное начертание в стиле заголовка, а не только у части слов.",
    matches: bad,
  })
}

function headingCase(prepared: Prepared, profile: Profile): Issue | null {
  if (!profile.headings.structuralUppercase) return null
  const bad = prepared.paragraphs.filter((paragraph) => {
    if (paragraph.role !== "heading" || !isStructuralTitle(paragraph.text)) return false
    const text = paragraph.text.trim()
    return text !== text.toLocaleUpperCase("ru-RU")
  })
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "headings.case",
    severity: "warning",
    title: "Структурный заголовок не прописными",
    detail: "Для профиля ГОСТ 7.32 заголовки вроде «ВВЕДЕНИЕ» и «СОДЕРЖАНИЕ» набирают прописными.",
    recommendation: "Наберите структурный заголовок прописными буквами, без точки в конце.",
    matches: bad,
  })
}

function headingStyles(prepared: Prepared, profile: Profile): Issue | null {
  if (!profile.headings.requireStyles) return null
  const bad = prepared.paragraphs.filter((paragraph) => paragraph.role === "heading" && paragraph.headingLevel == null)
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "headings.styles",
    severity: "warning",
    title: "Заголовок набран без стиля",
    detail: "Текст похож на заголовок раздела, но у абзаца нет стиля «Заголовок» и уровня структуры. Оглавление Word из таких строк не соберётся.",
    recommendation: "Назначьте стили «Заголовок 1», «Заголовок 2» и дальше. Не выделяйте заголовок только полужирным и центром.",
    matches: bad,
  })
}

function toc(prepared: Prepared, profile: Profile): Issue | null {
  if (!profile.structure.requireToc || prepared.structure.hasToc) return null
  return issue({
    ruleId: "structure.toc",
    severity: "error",
    title: "Нет содержания",
    detail: `Не найден заголовок из списка: ${profile.structure.tocTitles.join(", ")}. Поле TOC тоже не найдено.`,
    recommendation: "Добавьте раздел «Содержание». Надёжнее собрать его полем оглавления из стилей заголовков.",
    count: 1,
  })
}

function introduction(prepared: Prepared): Issue | null {
  if (prepared.structure.hasIntroduction) return null
  return issue({
    ruleId: "structure.introduction",
    severity: "warning",
    title: "Нет введения",
    detail: "Среди заголовков нет «Введение».",
    recommendation: "Добавьте структурный заголовок «Введение».",
    count: 1,
  })
}

function conclusion(prepared: Prepared): Issue | null {
  if (prepared.structure.hasConclusion) return null
  return issue({
    ruleId: "structure.conclusion",
    severity: "warning",
    title: "Нет заключения",
    detail: "Среди заголовков нет «Заключение».",
    recommendation: "Добавьте структурный заголовок «Заключение».",
    count: 1,
  })
}

function bibliography(prepared: Prepared, profile: Profile): Issue | null {
  if (!profile.structure.requireBibliography) return null
  if (!prepared.structure.bibliographyHeading) {
    return issue({
      ruleId: "structure.bibliography",
      severity: "error",
      title: "Нет списка источников",
      detail: `Не найден заголовок: ${profile.structure.bibliographyTitles.join(", ")}.`,
      recommendation: "Добавьте список источников отдельным заголовком. Записи под ним сервис тоже просматривает.",
      count: 1,
    })
  }
  const weak = prepared.paragraphs.filter((paragraph) => {
    if (paragraph.role !== "bibliography" || paragraph.text.trim().length <= 15) return false
    return !/\b(?:19|20)\d{2}\b/.test(paragraph.text)
  })
  if (weak.length === 0 || prepared.structure.bibliographyCount === 0) return null
  if (weak.length < Math.ceil(prepared.structure.bibliographyCount / 2)) return null
  return aggregate({
    ruleId: "structure.bibliography",
    severity: "warning",
    title: "Записи списка источников без года",
    detail: "Это не полная проверка ГОСТ Р 7.0.100. Сервис смотрит только грубый признак: в записи обычно есть год.",
    recommendation: "Сверьте записи со списком источников по методичке. Год, издательство и объём лучше не оставлять «на потом».",
    matches: weak,
  })
}

function citations(prepared: Prepared): Issue | null {
  if (prepared.structure.citationCount > 0) return null
  return issue({
    ruleId: "structure.citations",
    severity: "warning",
    title: "В тексте нет ссылок на источники",
    detail: "Список источников есть, а отсылок вида [1] в тексте не найдено.",
    recommendation: "Проставьте ссылки в квадратных скобках там, где используете источник.",
    count: 1,
  })
}

function figureCaptions(model: DocumentModel, prepared: Prepared, profile: Profile): Issue | null {
  const byIndex = indexMap(prepared.paragraphs)
  const issues: Paragraph[] = []
  const position: Paragraph[] = []
  const dash: Paragraph[] = []
  for (let index = 0; index < model.flow.length; index += 1) {
    const item = model.flow[index]
    if (item.type !== "paragraph") continue
    const paragraph = byIndex.get(item.index)
    if (!paragraph?.hasDrawing) continue
    const next = neighbor(model.flow, byIndex, index, 1)
    const previous = neighbor(model.flow, byIndex, index, -1)
    const selfCaption = paragraph.role === "caption-figure"
    if (!selfCaption && next?.role !== "caption-figure") {
      if (previous?.role === "caption-figure") position.push(previous)
      else issues.push(paragraph)
    }
  }
  for (const paragraph of prepared.paragraphs) {
    if (paragraph.role !== "caption-figure" || !profile.captions.requireEmDash) continue
    if (!usesEmDash(paragraph.text)) dash.push(paragraph)
  }
  if (issues.length === 0 && position.length === 0 && dash.length === 0) return null
  if (issues.length > 0) {
    return aggregate({
      ruleId: "captions.figures",
      severity: "warning",
      title: "У рисунка нет подписи",
      detail: "Подпись к рисунку ищут в следующем абзаце. Ожидается вид «Рисунок 1 — Название».",
      recommendation: "Поставьте подпись под рисунком: «Рисунок 1 — Название».",
      matches: issues,
    })
  }
  if (position.length > 0) {
    return aggregate({
      ruleId: "captions.figures",
      severity: "warning",
      title: "Подпись стоит над рисунком",
      detail: "Для рисунка подпись обычно ставят снизу, для таблицы — сверху.",
      recommendation: "Перенесите подпись рисунка под изображение.",
      matches: position,
    })
  }
  return aggregate({
    ruleId: "captions.figures",
    severity: "warning",
    title: "В подписи рисунка нет длинного тире",
    detail: "Профиль ждёт «Рисунок 1 — Название», с тире «—», а не дефисом.",
    recommendation: "Поставьте длинное тире между номером и названием.",
    matches: dash,
  })
}

function tableCaptions(model: DocumentModel, prepared: Prepared, profile: Profile): Issue | null {
  const byIndex = indexMap(prepared.paragraphs)
  const missing: Paragraph[] = []
  for (let index = 0; index < model.flow.length; index += 1) {
    const item = model.flow[index]
    if (item.type !== "table") continue
    const previous = neighbor(model.flow, byIndex, index, -1)
    const firstCell = item.paragraphIndexes.map((paragraphIndex) => byIndex.get(paragraphIndex)).find((paragraph) => paragraph && paragraph.text.trim())
    const captionAbove = previous?.role === "caption-table"
    const captionInside = firstCell?.role === "caption-table"
    if (!captionAbove && !captionInside) {
      missing.push(firstCell ?? previous ?? prepared.paragraphs[0])
    }
  }
  const dash = prepared.paragraphs.filter(
    (paragraph) => paragraph.role === "caption-table" && profile.captions.requireEmDash && !usesEmDash(paragraph.text),
  )
  const present = missing.filter((paragraph): paragraph is Paragraph => Boolean(paragraph))
  if (present.length === 0 && dash.length === 0) return null
  if (present.length > 0 && model.flow.some((item) => item.type === "table")) {
    return aggregate({
      ruleId: "captions.tables",
      severity: "warning",
      title: "У таблицы нет подписи",
      detail: "Подпись ищут в абзаце сразу над таблицей. Ожидается «Таблица 1 — Название».",
      recommendation: "Поставьте подпись над таблицей.",
      matches: present,
    })
  }
  return aggregate({
    ruleId: "captions.tables",
    severity: "warning",
    title: "В подписи таблицы нет длинного тире",
    detail: "Профиль ждёт «Таблица 1 — Название».",
    recommendation: "Поставьте длинное тире между номером и названием.",
    matches: dash,
  })
}

function captionNumbering(prepared: Prepared): Issue | null {
  const figure = sequenceProblems(prepared.structure.figureNumbers)
  const table = sequenceProblems(prepared.structure.tableNumbers)
  if (!figure && !table) return null
  const parts = [figure ? `рисунки: ${figure}` : "", table ? `таблицы: ${table}` : ""].filter(Boolean)
  return issue({
    ruleId: "captions.numbering",
    severity: "warning",
    title: "Нумерация рисунков или таблиц сбита",
    detail: parts.join(". "),
    recommendation: "Пронумеруйте рисунки и таблицы отдельно, по порядку, без пропусков и повторов.",
    count: 1,
  })
}

function doubleSpaces(prepared: Prepared): Issue | null {
  return textRule(prepared, "hygiene.double-spaces", "Двойные пробелы", / {2,}/, "Уберите повторы пробелов. Выравнивание делает Word, не пробелы.")
}

function straightQuotes(prepared: Prepared): Issue | null {
  return textRule(
    prepared,
    "hygiene.quotes",
    "Прямые или английские кавычки",
    /["“”„]/,
    "В русском тексте ставьте кавычки-ёлочки «».",
  )
}

function spacedHyphen(prepared: Prepared): Issue | null {
  return textRule(
    prepared,
    "hygiene.dash",
    "Дефис вместо тире",
    /(^|\s)-{1,2}(\s|$)/,
    "Между словами ставьте длинное тире «—», не дефис.",
  )
}

function spaceBeforePunctuation(prepared: Prepared): Issue | null {
  return textRule(
    prepared,
    "hygiene.punctuation",
    "Пробел перед знаком препинания",
    /[ \t]+[,.;:!?]/,
    "Уберите пробел перед запятой, точкой и другими знаками.",
  )
}

function textRule(
  prepared: Prepared,
  ruleId: string,
  title: string,
  pattern: RegExp,
  recommendation: string,
): Issue | null {
  const bad = prepared.paragraphs.filter((paragraph) => {
    if (paragraph.role === "empty" || paragraph.role === "toc" || paragraph.role === "drawing" || paragraph.role === "table-cell") {
      return false
    }
    return pattern.test(paragraph.text)
  })
  if (bad.length === 0) return null
  return aggregate({
    ruleId,
    severity: "warning",
    title,
    detail: "Замечание собрано по всему тексту, кроме оглавления и ячеек таблиц.",
    recommendation,
    matches: bad,
  })
}

function emptyRuns(prepared: Prepared): Issue | null {
  let run = 0
  let groups = 0
  let example: Paragraph | undefined
  const flush = () => {
    if (run >= 2) {
      groups += 1
    }
    run = 0
  }
  for (const paragraph of prepared.paragraphs) {
    if (paragraph.inTable) {
      flush()
      continue
    }
    if (paragraph.role === "empty" && !paragraph.hasPageBreak) {
      run += 1
      example ??= paragraph
    } else flush()
  }
  flush()
  if (groups === 0) return null
  return issue({
    ruleId: "hygiene.empty",
    severity: "warning",
    title: "Пустые абзацы подряд",
    detail: `Найдено мест, где пустые абзацы стоят пачкой: ${groups}. Так обычно набирают отступ перед заголовком вместо интервала.`,
    recommendation: "Удалите пустые абзацы. Расстояние до заголовка задайте интервалом «перед» у стиля заголовка.",
    count: groups,
    examples: example ? [{ paragraph: example.index, excerpt: "пустой абзац" }] : [],
  })
}

function manualLists(prepared: Prepared): Issue | null {
  const bad = prepared.paragraphs.filter(
    (paragraph) => paragraph.role === "body" && /^\s*(?:\d{1,2}[.)]|[-•])\s+\S/.test(paragraph.text),
  )
  if (bad.length === 0) return null
  return aggregate({
    ruleId: "hygiene.lists",
    severity: "warning",
    title: "Список набран вручную",
    detail: "Абзац начинается с номера или дефиса, но не является нумерованным списком Word.",
    recommendation: "Соберите перечень кнопкой маркированного или нумерованного списка, чтобы отступы были одинаковыми.",
    matches: bad,
  })
}

function revisions(model: DocumentModel): Issue | null {
  if (model.stats.revisionCount === 0) return null
  return issue({
    ruleId: "document.revisions",
    severity: "warning",
    title: "В файле остались правки",
    detail: `Найдены вставки или удаления режима рецензирования: ${model.stats.revisionCount}.`,
    recommendation: "Примите или отклоните правки и выключите запись исправлений перед сдачей.",
    count: 1,
  })
}

function comments(model: DocumentModel): Issue | null {
  if (!model.stats.hasComments) return null
  return issue({
    ruleId: "document.comments",
    severity: "warning",
    title: "В файле остались примечания",
    detail: "К документу приложен comments.xml.",
    recommendation: "Удалите примечания Word перед сдачей на кафедру.",
    count: 1,
  })
}

function formulas(model: DocumentModel): Issue | null {
  if (model.stats.formulaCount === 0) return null
  return issue({
    ruleId: "document.formulas",
    severity: "note",
    title: "Формулы не проверялись",
    detail: `В тексте есть формулы: ${model.stats.formulaCount}. Их набор, нумерация справа и ссылки в тексте остаются нормоконтролёру.`,
    recommendation: "Проверьте формулы глазами: номер у правого поля, а в тексте есть отсылка.",
    count: model.stats.formulaCount,
  })
}

function shortDocument(model: DocumentModel, prepared: Prepared): Issue | null {
  if (model.stats.wordCount >= 180 || prepared.structure.headings.length >= 3) return null
  return issue({
    ruleId: "document.length",
    severity: "note",
    title: "Похоже на фрагмент, а не на всю работу",
    detail: `В файле около ${model.stats.wordCount} слов. Структурные проверки выполнены, но отсутствие введения или списка источников может быть из-за того, что загружена только глава.`,
    recommendation: "Для предзащиты загрузите полный DOCX, а не выдержку.",
    count: 1,
  })
}

function lineMultiple(paragraph: Paragraph, profile: Profile): number | undefined {
  const spacing = paragraph.props.spacing
  if (!spacing?.line) return 1
  const rule = spacing.lineRule ?? "auto"
  if (rule === "auto") return spacing.line / 240
  const size = paragraph.dominant.sizePt ?? profile.body.fontSizePt
  const single = ptToTwip(size)
  if (single <= 0) return undefined
  return spacing.line / single
}

function firstLineMm(paragraph: Paragraph): number {
  const indent = paragraph.props.indent
  if (!indent) return 0
  if (indent.hanging != null && indent.firstLine == null) return 0
  if (indent.firstLine != null) return twipToMm(indent.firstLine)
  return 0
}

function alignLabel(value: Paragraph["props"]["align"]): string {
  if (value === "both") return "по ширине"
  if (value === "center") return "по центру"
  if (value === "right") return "по правому краю"
  return "по левому краю"
}

function indexMap(paragraphs: Paragraph[]): Map<number, Paragraph> {
  return new Map(paragraphs.map((paragraph) => [paragraph.index, paragraph]))
}

function neighbor(
  flow: DocumentModel["flow"],
  byIndex: Map<number, Paragraph>,
  from: number,
  direction: 1 | -1,
): Paragraph | undefined {
  for (let index = from + direction; index >= 0 && index < flow.length; index += direction) {
    const item = flow[index]
    if (item.type === "paragraph") {
      const paragraph = byIndex.get(item.index)
      if (paragraph && paragraph.role !== "empty") return paragraph
    } else if (direction === -1) {
      return undefined
    }
  }
  return undefined
}

function unique(values: string[]): string[] {
  return [...new Set(values)]
}

function paragraphNote(paragraphs: Paragraph[]): string {
  return `Абзацев с расхождением: ${paragraphs.length}.`
}

function aggregate(input: {
  ruleId: string
  severity: Issue["severity"]
  title: string
  detail: string
  expected?: string
  actual?: string
  recommendation: string
  matches: Paragraph[]
}): Issue {
  const matches = input.matches.filter((paragraph) => paragraph != null)
  return issue({
    ruleId: input.ruleId,
    severity: input.severity,
    title: input.title,
    detail: input.detail,
    expected: input.expected,
    actual: input.actual,
    recommendation: input.recommendation,
    count: matches.length,
    examples: matches.slice(0, 3).map((paragraph) => ({
      paragraph: paragraph.index,
      excerpt: excerpt(paragraph.text) || "без текста",
    })),
  })
}

function issue(input: {
  ruleId: string
  severity: Issue["severity"]
  title: string
  detail: string
  expected?: string
  actual?: string
  recommendation: string
  count: number
  examples?: Issue["examples"]
}): Issue {
  return {
    ruleId: input.ruleId,
    severity: input.severity,
    title: input.title,
    detail: input.detail,
    expected: input.expected,
    actual: input.actual,
    recommendation: input.recommendation,
    count: input.count,
    examples: input.examples ?? [],
  }
}
