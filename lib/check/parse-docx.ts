import JSZip from "jszip"
import { wordCount } from "./text"
import type {
  Alignment,
  DocumentModel,
  FlowItem,
  FooterInfo,
  IndentProps,
  LineRule,
  Paragraph,
  ParagraphProps,
  RunProps,
  SectionInfo,
  SpacingProps,
} from "./types"
import { attr, descendants, elements, first, named, parseXml, type XmlElement } from "./xml"

const CONTAINER_NAMES = new Set([
  "hyperlink",
  "ins",
  "smartTag",
  "customXml",
  "sdt",
  "sdtContent",
  "AlternateContent",
  "Choice",
  "Fallback",
])

type StyleDef = {
  styleId: string
  type: string
  name: string
  basedOn?: string
  isDefault: boolean
  p: ParagraphProps
  r: RunProps
}

type ThemeFonts = { major?: string; minor?: string }

type StyleContext = {
  styles: Map<string, StyleDef>
  defaults: { p: ParagraphProps; r: RunProps }
  defaultParagraphStyleId?: string
  theme: ThemeFonts
}

export class DocxError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "DocxError"
  }
}

export async function parseDocx(data: ArrayBuffer, fileName: string): Promise<DocumentModel> {
  if (data.byteLength < 4) {
    throw new DocxError("Файл пустой.")
  }
  const bytes = new Uint8Array(data.slice(0, 2))
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new DocxError(
      "Это не DOCX. Старый формат DOC и PDF здесь не разбираются: в них нет стилей Word. Сохраните работу как «Документ Word (*.docx)».",
    )
  }
  if (data.byteLength > 20 * 1024 * 1024) {
    throw new DocxError("Файл больше 20 МБ. Для нормоконтроля обычно хватает DOCX без встроенных сканов.")
  }

  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(data)
  } catch {
    throw new DocxError("Архив DOCX повреждён, Word-файл из него не читается.")
  }

  const documentFile = zip.file("word/document.xml")
  if (!documentFile) {
    throw new DocxError("В архиве нет word/document.xml. Похоже, это не документ Word.")
  }

  const documentXml = await documentFile.async("string")
  const stylesXml = await readOptional(zip, "word/styles.xml")
  const numberingXml = await readOptional(zip, "word/numbering.xml")
  const relsXml = await readOptional(zip, "word/_rels/document.xml.rels")
  const themePath = themeTarget(relsXml) ?? "word/theme/theme1.xml"
  const themeXml = await readOptional(zip, themePath)
  const theme = readTheme(themeXml)
  const context = readStyles(stylesXml, theme)
  const numberingIndents = readNumbering(numberingXml, theme)
  const relationships = readRelationships(relsXml)

  const footers: FooterInfo[] = []
  for (const [relId, target] of relationships.footers) {
    const footerXml = await readOptional(zip, target)
    if (footerXml) footers.push(readFooter(relId, footerXml))
  }
  for (const [relId, target] of relationships.headers) {
    const headerXml = await readOptional(zip, target)
    if (!headerXml) continue
    const header = readFooter(relId, headerXml)
    if (header.hasPageField || header.hasPlainNumber) footers.push(header)
  }

  const root = parseXml(documentXml)
  const body = first(root, "body")
  if (!body) throw new DocxError("В документе нет тела word/document.")

  const paragraphs: Paragraph[] = []
  const flow: FlowItem[] = []
  const sections: SectionInfo[] = []
  let sectionIndex = 0
  let sectionStart = 0
  let tableCounter = 0

  const closeSection = (sectPr: XmlElement | undefined) => {
    const info = readSection(sectPr, sectionIndex)
    info.paragraphCount = paragraphs.length - sectionStart
    sections.push(info)
    sectionIndex += 1
    sectionStart = paragraphs.length
  }

  const walk = (container: XmlElement, flags: { inTable: boolean; inToc: boolean }) => {
    for (const child of elements(container)) {
      const name = child.localName
      if (name === "p") {
        const paragraph = readParagraph(child, paragraphs.length + 1, sectionIndex, flags, context, numberingIndents)
        paragraphs.push(paragraph)
        if (!flags.inTable) flow.push({ type: "paragraph", index: paragraph.index })
        const sectPr = first(first(child, "pPr"), "sectPr")
        if (sectPr && !flags.inTable) closeSection(sectPr)
      } else if (name === "tbl") {
        const indexes: number[] = []
        tableCounter += 1
        const visitTable = (table: XmlElement) => {
          for (const row of named(table, "tr")) {
            for (const cell of named(row, "tc")) {
              const before = paragraphs.length
              walk(cell, { inTable: true, inToc: flags.inToc })
              for (let index = before; index < paragraphs.length; index += 1) {
                indexes.push(paragraphs[index].index)
              }
            }
          }
        }
        visitTable(child)
        if (!flags.inTable) {
          flow.push({ type: "table", tableIndex: tableCounter, paragraphIndexes: indexes })
        }
      } else if (name === "sdt") {
        const content = first(child, "sdtContent")
        if (content) walk(content, { ...flags, inToc: flags.inToc || sdtIsToc(child) })
      } else if (name === "sectPr" && !flags.inTable) {
        closeSection(child)
      } else if (name === "customXml" || name === "AlternateContent") {
        walk(child, flags)
      }
    }
  }

  walk(body, { inTable: false, inToc: false })
  if (sections.length === 0 || sectionStart < paragraphs.length) {
    closeSection(first(body, "sectPr"))
  }

  const fontChars = new Map<string, number>()
  let formulaCount = 0
  for (const paragraph of paragraphs) {
    if (paragraph.dominant.font && paragraph.text.trim()) {
      const chars = paragraph.text.replace(/\s/g, "").length
      fontChars.set(paragraph.dominant.font, (fontChars.get(paragraph.dominant.font) ?? 0) + chars)
    }
  }
  formulaCount = descendants(body, "oMath").length + descendants(body, "oMathPara").length

  return {
    fileName,
    paragraphs,
    flow,
    sections,
    footers,
    stats: {
      wordCount: paragraphs.reduce((sum, paragraph) => sum + wordCount(paragraph.text), 0),
      revisionCount: (documentXml.match(/<w:(?:ins|del)\b/g) ?? []).length,
      hasComments: Boolean(zip.file("word/comments.xml") || zip.file("word/commentsExtended.xml")),
      formulaCount,
      fonts: [...fontChars.entries()]
        .map(([name, chars]) => ({ name, chars }))
        .sort((a, b) => b.chars - a.chars),
    },
  }
}

async function readOptional(zip: JSZip, path: string): Promise<string | undefined> {
  const file = zip.file(path.replace(/^\/+/, ""))
  if (!file) return undefined
  return file.async("string")
}

function themeTarget(relsXml: string | undefined): string | undefined {
  if (!relsXml) return undefined
  const root = parseXml(relsXml)
  for (const rel of elements(root)) {
    const type = attr(rel, "Type") ?? ""
    if (type.endsWith("/theme")) {
      return resolvePart(attr(rel, "Target") ?? "")
    }
  }
  return undefined
}

function readRelationships(relsXml: string | undefined): {
  footers: Map<string, string>
  headers: Map<string, string>
} {
  const footers = new Map<string, string>()
  const headers = new Map<string, string>()
  if (!relsXml) return { footers, headers }
  const root = parseXml(relsXml)
  for (const rel of elements(root)) {
    const id = attr(rel, "Id")
    const type = attr(rel, "Type") ?? ""
    const target = resolvePart(attr(rel, "Target") ?? "")
    if (!id || !target) continue
    if (type.endsWith("/footer")) footers.set(id, target)
    if (type.endsWith("/header")) headers.set(id, target)
  }
  return { footers, headers }
}

function resolvePart(target: string): string {
  const clean = target.replace(/\\/g, "/").replace(/^\/+/, "")
  if (!clean) return ""
  if (clean.startsWith("word/")) return clean
  return `word/${clean.replace(/^\.\//, "")}`
}

function readTheme(xml: string | undefined): ThemeFonts {
  if (!xml) return {}
  const root = parseXml(xml)
  const scheme = descendants(root, "fontScheme")[0]
  if (!scheme) return {}
  const major = attr(first(first(scheme, "majorFont"), "latin"), "typeface")
  const minor = attr(first(first(scheme, "minorFont"), "latin"), "typeface")
  return { major, minor }
}

function readStyles(xml: string | undefined, theme: ThemeFonts): StyleContext {
  const styles = new Map<string, StyleDef>()
  const defaults = { p: {} as ParagraphProps, r: {} as RunProps }
  let defaultParagraphStyleId: string | undefined
  if (!xml) return { styles, defaults, defaultParagraphStyleId, theme }
  const root = parseXml(xml)
  const docDefaults = first(root, "docDefaults")
  if (docDefaults) {
    defaults.r = readRunProps(first(first(docDefaults, "rPrDefault"), "rPr"), theme)
    defaults.p = readParagraphProps(first(first(docDefaults, "pPrDefault"), "pPr"), theme)
  }
  for (const style of named(root, "style")) {
    const styleId = attr(style, "styleId")
    if (!styleId) continue
    const def: StyleDef = {
      styleId,
      type: attr(style, "type") ?? "paragraph",
      name: attr(first(style, "name"), "val") ?? styleId,
      basedOn: attr(first(style, "basedOn"), "val"),
      isDefault: attr(style, "default") === "1" || attr(style, "default") === "true",
      p: readParagraphProps(first(style, "pPr"), theme),
      r: readRunProps(first(style, "rPr"), theme),
    }
    styles.set(styleId, def)
    if (def.isDefault && def.type === "paragraph") defaultParagraphStyleId = styleId
  }
  if (!defaultParagraphStyleId) {
    const normal = [...styles.values()].find(
      (style) => style.type === "paragraph" && style.name.toLowerCase() === "normal",
    )
    defaultParagraphStyleId = normal?.styleId
  }
  return { styles, defaults, defaultParagraphStyleId, theme }
}

function readNumbering(xml: string | undefined, theme: ThemeFonts): Map<string, IndentProps | undefined> {
  const indents = new Map<string, IndentProps | undefined>()
  if (!xml) return indents
  const root = parseXml(xml)
  const abstract = new Map<string, Map<number, IndentProps | undefined>>()
  for (const node of named(root, "abstractNum")) {
    const id = attr(node, "abstractNumId")
    if (!id) continue
    const levels = new Map<number, IndentProps | undefined>()
    for (const level of named(node, "lvl")) {
      const ilvl = Number(attr(level, "ilvl") ?? "0")
      levels.set(ilvl, readParagraphProps(first(level, "pPr"), theme).indent)
    }
    abstract.set(id, levels)
  }
  for (const num of named(root, "num")) {
    const numId = attr(num, "numId")
    const abstractId = attr(first(num, "abstractNumId"), "val")
    if (!numId || !abstractId) continue
    const levels = abstract.get(abstractId)
    if (!levels) continue
    for (const [ilvl, indent] of levels) indents.set(`${numId}:${ilvl}`, indent)
  }
  return indents
}

function readSection(sectPr: XmlElement | undefined, index: number): SectionInfo {
  const pgSz = first(sectPr, "pgSz")
  const pgMar = first(sectPr, "pgMar")
  const titlePg = first(sectPr, "titlePg")
  return {
    index,
    widthTwip: numberAttr(pgSz, "w"),
    heightTwip: numberAttr(pgSz, "h"),
    orient: attr(pgSz, "orient") ?? "portrait",
    margins: pgMar
      ? {
          top: numberAttr(pgMar, "top") ?? 0,
          right: numberAttr(pgMar, "right") ?? 0,
          bottom: numberAttr(pgMar, "bottom") ?? 0,
          left: numberAttr(pgMar, "left") ?? 0,
        }
      : undefined,
    titlePg: titlePg ? on(titlePg) : false,
    footerRelIds: referenceIds(sectPr, "footerReference"),
    headerRelIds: referenceIds(sectPr, "headerReference"),
    paragraphCount: 0,
  }
}

function referenceIds(sectPr: XmlElement | undefined, name: string): string[] {
  return named(sectPr, name)
    .map((node) => attr(node, "id"))
    .filter((id): id is string => Boolean(id))
}

function readFooter(relId: string, xml: string): FooterInfo {
  const root = parseXml(xml)
  const paragraphs = descendants(root, "p")
  let hasPageField = false
  let hasPlainNumber = false
  let pageAlign: Alignment | undefined
  const texts: string[] = []
  for (const paragraph of paragraphs) {
    const fields: string[] = []
    let text = ""
    collectRunContent(paragraph, (chunk, field) => {
      text += chunk
      if (field) fields.push(field)
    })
    texts.push(text)
    const page = fields.some((field) => /\bPAGE\b/.test(field))
    if (page) {
      hasPageField = true
      pageAlign = readParagraphProps(first(paragraph, "pPr"), {}).align ?? pageAlign
    }
    if (/^\s*\d+\s*$/.test(text)) hasPlainNumber = true
  }
  return { relId, hasPageField, hasPlainNumber, pageAlign, text: texts.join(" ").trim() }
}

function sdtIsToc(sdt: XmlElement): boolean {
  const props = first(sdt, "sdtPr")
  if (!props) return false
  const gallery = descendants(props, "docPartGallery")[0]
  const galleryValue = attr(gallery, "val") ?? ""
  if (/table of contents/i.test(galleryValue)) return true
  const alias = attr(first(props, "alias"), "val") ?? ""
  return /содержан|оглавлен|toc/i.test(alias)
}

function readParagraph(
  node: XmlElement,
  index: number,
  sectionIndex: number,
  flags: { inTable: boolean; inToc: boolean },
  context: StyleContext,
  numberingIndents: Map<string, IndentProps | undefined>,
): Paragraph {
  const direct = readParagraphProps(first(node, "pPr"), context.theme)
  const resolved = resolveStyle(direct.styleId, context)
  let props = mergeParagraph(resolved.p, direct)
  let baseRun = mergeRun(resolved.r, resolved.p.rPr)
  baseRun = mergeRun(baseRun, direct.rPr)
  if (props.numId && props.numId > 0) {
    const numbered = numberingIndents.get(`${props.numId}:${props.ilvl ?? 0}`)
    if (numbered) props = { ...props, indent: { ...props.indent, ...numbered } }
  }

  const fields: string[] = []
  let text = ""
  let hasDrawing = false
  let hasPageBreak = false
  const runs: { text: string; props: RunProps }[] = []

  const visit = (current: XmlElement) => {
    for (const child of elements(current)) {
      const name = child.localName
      if (name === "r") {
        const runDirect = readRunProps(first(child, "rPr"), context.theme)
        const styleId = attr(first(first(child, "rPr"), "rStyle"), "val")
        const charStyle = styleId ? resolveStyle(styleId, context).r : {}
        const runProps = mergeRun(mergeRun(baseRun, charStyle), runDirect)
        if (runProps.vanish) continue
        let runText = ""
        for (const part of elements(child)) {
          if (part.localName === "t") runText += part.textContent ?? ""
          else if (part.localName === "tab") runText += "\t"
          else if (part.localName === "br" || part.localName === "cr") {
            if (attr(part, "type") === "page") {
              hasPageBreak = true
              runText += "\n"
            } else runText += "\n"
          } else if (part.localName === "drawing" || part.localName === "pict" || part.localName === "object") {
            hasDrawing = true
          } else if (part.localName === "instrText") {
            fields.push(part.textContent ?? "")
          } else if (part.localName === "sym") {
            const code = attr(part, "char")
            if (code) runText += String.fromCodePoint(Number.parseInt(code, 16))
          } else if (part.localName === "AlternateContent") {
            if (descendants(part, "drawing").length > 0) hasDrawing = true
          }
        }
        runs.push({ text: runText, props: runProps })
        text += runText
      } else if (name === "hyperlink" || name === "ins" || name === "smartTag" || name === "customXml") {
        visit(child)
      } else if (name === "sdt") {
        const content = first(child, "sdtContent")
        if (content) visit(content)
      } else if (name === "fldSimple") {
        fields.push(attr(child, "instr") ?? "")
        visit(child)
      } else if (name === "AlternateContent") {
        if (descendants(child, "drawing").length > 0) hasDrawing = true
        visit(child)
      } else if (name && CONTAINER_NAMES.has(name)) {
        visit(child)
      }
    }
  }
  visit(node)

  const style = direct.styleId ? context.styles.get(direct.styleId) : undefined
  return {
    index,
    text,
    styleId: direct.styleId,
    styleName: style?.name,
    props,
    dominant: dominantRun(runs, baseRun),
    role: "body",
    hasDrawing,
    hasPageBreak,
    inTable: flags.inTable,
    inToc: flags.inToc,
    fields,
    sectionIndex,
    headingLevel: headingLevel(style?.name, direct.styleId, props.outlineLvl),
  }
}

function collectRunContent(paragraph: XmlElement, onChunk: (text: string, field?: string) => void) {
  const visit = (current: XmlElement) => {
    for (const child of elements(current)) {
      if (child.localName === "r") {
        for (const part of elements(child)) {
          if (part.localName === "t") onChunk(part.textContent ?? "")
          else if (part.localName === "instrText") onChunk("", part.textContent ?? "")
          else if (part.localName === "tab") onChunk("\t")
        }
      } else if (child.localName === "fldSimple") {
        onChunk("", attr(child, "instr") ?? "")
        visit(child)
      } else if (child.localName !== "pPr") {
        visit(child)
      }
    }
  }
  visit(paragraph)
}

function dominantRun(runs: { text: string; props: RunProps }[], fallback: RunProps): RunProps {
  const scores = new Map<string, { props: RunProps; chars: number }>()
  for (const run of runs) {
    const chars = run.text.replace(/\s/g, "").length
    if (chars === 0) continue
    const key = `${run.props.font ?? ""}|${run.props.sizePt ?? ""}|${run.props.bold ?? ""}|${run.props.color ?? ""}|${run.props.lang ?? ""}`
    const existing = scores.get(key)
    if (existing) existing.chars += chars
    else scores.set(key, { props: run.props, chars })
  }
  let best: { props: RunProps; chars: number } | undefined
  for (const score of scores.values()) {
    if (!best || score.chars > best.chars) best = score
  }
  return best?.props ?? fallback
}

function headingLevel(styleName: string | undefined, styleId: string | undefined, outline: number | undefined): number | undefined {
  if (outline != null && outline >= 0 && outline <= 8) return outline + 1
  const blob = `${styleName ?? ""} ${styleId ?? ""}`.toLowerCase()
  if (/toc|оглавление|содержание/.test(blob)) return undefined
  const match = blob.match(/heading\s*(\d)|заголовок\s*(\d)|heading(\d)/)
  if (match) return Number(match[1] || match[2] || match[3])
  if (/(^|\s)title(\s|$)|название/.test(blob) && !/subtitle|подзаголовок/.test(blob)) return 1
  return undefined
}

function resolveStyle(styleId: string | undefined, context: StyleContext): { p: ParagraphProps; r: RunProps } {
  const chain: StyleDef[] = []
  const seen = new Set<string>()
  let current = styleId ?? context.defaultParagraphStyleId
  while (current && !seen.has(current)) {
    seen.add(current)
    const style = context.styles.get(current)
    if (!style) break
    chain.push(style)
    current = style.basedOn
  }
  chain.reverse()
  let p: ParagraphProps = { ...context.defaults.p }
  let r: RunProps = { ...context.defaults.r }
  for (const style of chain) {
    p = mergeParagraph(p, style.p)
    r = mergeRun(r, style.r)
    if (style.p.rPr) r = mergeRun(r, style.p.rPr)
  }
  return { p, r }
}

function readRunProps(node: XmlElement | undefined, theme: ThemeFonts): RunProps {
  if (!node) return {}
  const fonts = first(node, "rFonts")
  let font = attr(fonts, "ascii") || attr(fonts, "hAnsi") || attr(fonts, "cs")
  if (!font) {
    const themeKey = attr(fonts, "asciiTheme") || attr(fonts, "hAnsiTheme") || ""
    if (themeKey.startsWith("major")) font = theme.major
    else if (themeKey.startsWith("minor")) font = theme.minor
  }
  const size = numberAttr(first(node, "sz"), "val")
  const boldNode = first(node, "b")
  const italicNode = first(node, "i")
  const underlineNode = first(node, "u")
  const colorNode = first(node, "color")
  const langNode = first(node, "lang")
  const vanishNode = first(node, "vanish")
  return {
    font,
    sizePt: size != null ? size / 2 : undefined,
    bold: boldNode ? on(boldNode) : undefined,
    italic: italicNode ? on(italicNode) : undefined,
    underline: underlineNode ? underlineOn(underlineNode) : undefined,
    color: colorNode ? (attr(colorNode, "val") ?? "auto") : undefined,
    lang: attr(langNode, "val"),
    vanish: vanishNode ? on(vanishNode) : undefined,
  }
}

function readParagraphProps(node: XmlElement | undefined, theme: ThemeFonts): ParagraphProps {
  if (!node) return {}
  const spacingNode = first(node, "spacing")
  const indentNode = first(node, "ind")
  const numPr = first(node, "numPr")
  const run = readRunProps(first(node, "rPr"), theme)
  const spacing: SpacingProps | undefined = spacingNode
    ? {
        before: numberAttr(spacingNode, "before"),
        after: numberAttr(spacingNode, "after"),
        line: numberAttr(spacingNode, "line"),
        lineRule: (attr(spacingNode, "lineRule") as LineRule | undefined) ?? (numberAttr(spacingNode, "line") != null ? "auto" : undefined),
        beforeAuto: attr(spacingNode, "beforeAutospacing") === "1" || attr(spacingNode, "beforeAutospacing") === "true",
        afterAuto: attr(spacingNode, "afterAutospacing") === "1" || attr(spacingNode, "afterAutospacing") === "true",
      }
    : undefined
  return {
    styleId: attr(first(node, "pStyle"), "val"),
    align: normalizeAlign(attr(first(node, "jc"), "val")),
    spacing,
    indent: indentNode
      ? {
          firstLine: numberAttr(indentNode, "firstLine"),
          hanging: numberAttr(indentNode, "hanging"),
          left: numberAttr(indentNode, "left"),
          right: numberAttr(indentNode, "right"),
          firstLineChars: numberAttr(indentNode, "firstLineChars"),
        }
      : undefined,
    outlineLvl: numberAttr(first(node, "outlineLvl"), "val"),
    numId: numberAttr(first(numPr, "numId"), "val"),
    ilvl: numberAttr(first(numPr, "ilvl"), "val"),
    rPr: hasRun(run) ? run : undefined,
  }
}

function mergeParagraph(base: ParagraphProps, over: ParagraphProps): ParagraphProps {
  return {
    styleId: over.styleId ?? base.styleId,
    align: over.align ?? base.align,
    spacing: mergeSpacing(base.spacing, over.spacing),
    indent: mergeIndent(base.indent, over.indent),
    outlineLvl: over.outlineLvl ?? base.outlineLvl,
    numId: over.numId ?? base.numId,
    ilvl: over.ilvl ?? base.ilvl,
    rPr: mergeRun(base.rPr ?? {}, over.rPr ?? {}),
  }
}

function mergeSpacing(base: SpacingProps | undefined, over: SpacingProps | undefined): SpacingProps | undefined {
  if (!over) return base
  if (!base) return over
  return {
    before: over.before ?? base.before,
    after: over.after ?? base.after,
    line: over.line ?? base.line,
    lineRule: over.lineRule ?? base.lineRule,
    beforeAuto: over.beforeAuto || base.beforeAuto,
    afterAuto: over.afterAuto || base.afterAuto,
  }
}

function mergeIndent(base: IndentProps | undefined, over: IndentProps | undefined): IndentProps | undefined {
  if (!over) return base
  if (!base) return over
  return {
    firstLine: over.firstLine ?? base.firstLine,
    hanging: over.hanging ?? base.hanging,
    left: over.left ?? base.left,
    right: over.right ?? base.right,
    firstLineChars: over.firstLineChars ?? base.firstLineChars,
  }
}

function mergeRun(base: RunProps | undefined, over: RunProps | undefined): RunProps {
  const left = base ?? {}
  const right = over ?? {}
  return {
    font: right.font ?? left.font,
    sizePt: right.sizePt ?? left.sizePt,
    bold: right.bold ?? left.bold,
    italic: right.italic ?? left.italic,
    underline: right.underline ?? left.underline,
    color: right.color ?? left.color,
    lang: right.lang ?? left.lang,
    vanish: right.vanish ?? left.vanish,
  }
}

function hasRun(run: RunProps): boolean {
  return Object.values(run).some((value) => value != null)
}

function on(node: XmlElement): boolean {
  const value = attr(node, "val")
  if (value == null) return true
  return value !== "0" && value !== "false" && value !== "off"
}

function underlineOn(node: XmlElement): boolean {
  const value = attr(node, "val")
  if (value == null) return true
  return value !== "none" && value !== "0" && value !== "false"
}

function numberAttr(node: XmlElement | undefined, name: string): number | undefined {
  const value = attr(node, name)
  if (value == null || value === "") return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function normalizeAlign(value: string | undefined): Alignment | undefined {
  if (!value) return undefined
  if (value === "both" || value === "distribute" || value === "justify") return "both"
  if (value === "center") return "center"
  if (value === "right" || value === "end") return "right"
  if (value === "left" || value === "start") return "left"
  return undefined
}
