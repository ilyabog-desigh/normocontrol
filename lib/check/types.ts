export type Severity = "error" | "warning" | "note"

export type Alignment = "left" | "center" | "right" | "both"

export type LineRule = "auto" | "exact" | "atLeast"

export type ParagraphRole =
  | "empty"
  | "title"
  | "heading"
  | "toc"
  | "body"
  | "list"
  | "caption-figure"
  | "caption-table"
  | "bibliography"
  | "table-cell"
  | "drawing"

export type RunProps = {
  font?: string
  sizePt?: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  color?: string
  lang?: string
  vanish?: boolean
}

export type SpacingProps = {
  before?: number
  after?: number
  line?: number
  lineRule?: LineRule
  beforeAuto?: boolean
  afterAuto?: boolean
}

export type IndentProps = {
  firstLine?: number
  hanging?: number
  left?: number
  right?: number
  firstLineChars?: number
}

export type ParagraphProps = {
  styleId?: string
  align?: Alignment
  spacing?: SpacingProps
  indent?: IndentProps
  outlineLvl?: number
  numId?: number
  ilvl?: number
  rPr?: RunProps
}

export type Paragraph = {
  index: number
  text: string
  styleId?: string
  styleName?: string
  props: ParagraphProps
  dominant: RunProps
  role: ParagraphRole
  hasDrawing: boolean
  hasPageBreak: boolean
  inTable: boolean
  inToc: boolean
  fields: string[]
  sectionIndex: number
  headingLevel?: number
}

export type FlowItem =
  | { type: "paragraph"; index: number }
  | { type: "table"; tableIndex: number; paragraphIndexes: number[] }

export type SectionInfo = {
  index: number
  widthTwip?: number
  heightTwip?: number
  orient: string
  margins?: { top: number; right: number; bottom: number; left: number }
  titlePg: boolean
  footerRelIds: string[]
  headerRelIds: string[]
  paragraphCount: number
}

export type FooterInfo = {
  relId: string
  hasPageField: boolean
  hasPlainNumber: boolean
  pageAlign?: Alignment
  text: string
}

export type DocumentModel = {
  fileName: string
  paragraphs: Paragraph[]
  flow: FlowItem[]
  sections: SectionInfo[]
  footers: FooterInfo[]
  stats: {
    wordCount: number
    revisionCount: number
    hasComments: boolean
    formulaCount: number
    fonts: { name: string; chars: number }[]
  }
}

export type Profile = {
  id: string
  name: string
  description: string
  builtin: boolean
  page: {
    widthMm: number
    heightMm: number
    marginTopMm: number
    marginRightMm: number
    marginBottomMm: number
    marginLeftMm: number
    toleranceMm: number
  }
  body: {
    fonts: string[]
    fontSizePt: number
    lineSpacing: number
    lineTolerance: number
    firstLineIndentMm: number
    alignment: "both" | "left"
    spacingBeforePt: number
    spacingAfterPt: number
    spacingTolerancePt: number
  }
  headings: {
    requireStyles: boolean
    forbidTrailingPeriod: boolean
    bold: boolean
    structuralUppercase: boolean
  }
  tables: {
    allowedFontSizesPt: number[]
  }
  captions: {
    requireEmDash: boolean
  }
  structure: {
    requireToc: boolean
    tocTitles: string[]
    requirePageNumbers: boolean
    requireBibliography: boolean
    bibliographyTitles: string[]
    requireIntroduction: boolean
    requireConclusion: boolean
    requireCitations: boolean
  }
  hygiene: {
    doubleSpaces: boolean
    straightQuotes: boolean
    spacedHyphen: boolean
    emptyParagraphs: boolean
    manualLists: boolean
    spaceBeforePunctuation: boolean
  }
  estimateMinutesManual: number
}

export type IssueExample = {
  paragraph: number
  excerpt: string
}

export type Issue = {
  ruleId: string
  severity: Severity
  title: string
  detail: string
  expected?: string
  actual?: string
  recommendation: string
  count: number
  examples: IssueExample[]
}

export type PassedCheck = {
  ruleId: string
  title: string
}

export type StructureSummary = {
  titleDetected: boolean
  hasToc: boolean
  hasIntroduction: boolean
  hasConclusion: boolean
  bibliographyHeading?: string
  bibliographyCount: number
  citationCount: number
  figureNumbers: number[]
  tableNumbers: number[]
  drawingCount: number
  tableCount: number
  headings: { level: number; text: string; paragraph: number }[]
}

export type CheckResult = {
  fileName: string
  profile: Profile
  issues: Issue[]
  passed: PassedCheck[]
  score: number
  durationMs: number
  structure: StructureSummary
  summary: {
    marginsMm?: { top: number; right: number; bottom: number; left: number }
    pageMm?: { width: number; height: number }
    wordCount: number
    paragraphCount: number
    fonts: { name: string; chars: number; share: number }[]
  }
}
