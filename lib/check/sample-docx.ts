import JSZip from "jszip"
import { mmToTwip } from "./units"

export type SampleAlign = "both" | "center" | "left" | "right"

export type SampleParagraph = {
  kind: "p"
  text?: string
  style?: "Normal" | "Heading1"
  align?: SampleAlign
  bold?: boolean
  font?: string
  sizePt?: number
  firstLineTwip?: number
  pageBreak?: boolean
  drawing?: boolean
  color?: string
}

export type SampleBlock = SampleParagraph | { kind: "table"; rows: string[][] } | { kind: "empty" }

export type SampleSpec = {
  marginsTwip: { top: number; right: number; bottom: number; left: number }
  pageWidth?: number
  pageHeight?: number
  footer?: "page" | "plain" | "none"
  normal: {
    font?: string
    themeMinor?: boolean
    sizeHalfPoints: number
    line: number
    before: number
    after: number
    firstLineTwip?: number
    align: SampleAlign
  }
  blocks: SampleBlock[]
}

const A4 = { width: 11906, height: 16838 }

const PIXEL_PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
  (char) => char.charCodeAt(0),
)

export async function buildDocx(spec: SampleSpec): Promise<ArrayBuffer> {
  const zip = new JSZip()
  const hasDrawing = spec.blocks.some((block) => block.kind === "p" && block.drawing)
  const footer = spec.footer ?? "page"
  zip.file("[Content_Types].xml", contentTypes(footer !== "none"))
  zip.file("_rels/.rels", rootRels())
  zip.file("word/_rels/document.xml.rels", documentRels(footer !== "none", hasDrawing))
  zip.file("word/styles.xml", stylesXml(spec))
  zip.file("word/theme/theme1.xml", themeXml())
  zip.file("word/document.xml", documentXml(spec, footer !== "none"))
  if (footer === "page") zip.file("word/footer1.xml", pageFooterXml())
  if (footer === "plain") zip.file("word/footer1.xml", plainFooterXml())
  if (hasDrawing) zip.file("word/media/image1.png", PIXEL_PNG)
  return zip.generateAsync({ type: "arraybuffer" })
}

export function buildSample(kind: "good" | "bad"): Promise<ArrayBuffer> {
  return buildDocx(kind === "good" ? goodSpec() : badSpec())
}

function goodSpec(): SampleSpec {
  const marginsTwip = {
    top: mmToTwip(20),
    right: mmToTwip(15),
    bottom: mmToTwip(20),
    left: mmToTwip(30),
  }
  const body = (text: string): SampleParagraph => ({ kind: "p", text, style: "Normal" })
  return {
    marginsTwip,
    footer: "page",
    normal: {
      font: "Times New Roman",
      sizeHalfPoints: 28,
      line: 360,
      before: 0,
      after: 0,
      firstLineTwip: mmToTwip(12.5),
      align: "both",
    },
    blocks: [
      title("МИНИСТЕРСТВО НАУКИ И ВЫСШЕГО ОБРАЗОВАНИЯ"),
      title("Выпускная квалификационная работа"),
      title("Сервис проверки оформления материалов ВКР"),
      { kind: "p", pageBreak: true, style: "Normal" },
      { kind: "p", text: "СОДЕРЖАНИЕ", style: "Heading1" },
      { kind: "p", text: "ВВЕДЕНИЕ", style: "Heading1" },
      body(
        "Цель работы — сократить время нормоконтроля за счёт проверки файла до сдачи на кафедру. Требования задаются профилем: поля, шрифт, интервал и обязательные разделы [1].",
      ),
      body(
        "Студент видит не общую оценку «плохо», а конкретный абзац: что ожидает профиль и что записано в стиле. Файл при этом остаётся в браузере.",
      ),
      { kind: "p", text: "1.1 Постановка задачи", style: "Heading1" },
      body(
        "Объект проверки — сам документ Word, а не пересказ методички. Предмет — те свойства оформления, которые можно прочитать из DOCX без участия человека [2].",
      ),
      { kind: "p", text: "Таблица 1 — Сравнение способов проверки", style: "Normal", align: "center", firstLineTwip: 0 },
      {
        kind: "table",
        rows: [
          ["Способ", "Что видно сервису"],
          ["Чек-лист кафедры", "Только итог сотрудника"],
          ["Профиль в сервисе", "Поля, шрифт, интервал, состав"],
        ],
      },
      { kind: "p", drawing: true, style: "Normal" },
      { kind: "p", text: "Рисунок 1 — Схема проверки", style: "Normal", align: "center", firstLineTwip: 0 },
      { kind: "p", text: "ЗАКЛЮЧЕНИЕ", style: "Heading1" },
      body(
        "Автоматическая проверка снимает однотипные замечания. Спорные места, формулы и конечную вёрстку PDF по-прежнему смотрит нормоконтролёр.",
      ),
      { kind: "p", text: "СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ", style: "Heading1" },
      body("1. ГОСТ 7.32-2017. Отчёт о научно-исследовательской работе. Структура и правила оформления. М.: Стандартинформ, 2017. 32 с."),
      body("2. Иванов И. И. Оформление выпускной квалификационной работы: методические указания. М.: Издательство, 2023. 48 с."),
    ],
  }
}

function badSpec(): SampleSpec {
  return {
    marginsTwip: {
      top: mmToTwip(20),
      right: mmToTwip(15),
      bottom: mmToTwip(20),
      left: mmToTwip(20),
    },
    footer: "none",
    normal: {
      font: "Calibri",
      sizeHalfPoints: 24,
      line: 240,
      before: 0,
      after: 160,
      align: "left",
    },
    blocks: [
      {
        kind: "p",
        text: "Введение.",
        align: "center",
        bold: true,
      },
      {
        kind: "p",
        text: 'Это  предложение со словами "проверка" и целью - сократить время.',
      },
      { kind: "empty" },
      { kind: "empty" },
      { kind: "p", text: "1. Первый пункт списка, набранный вручную." },
      { kind: "table", rows: [["Показатель", "Значение"], ["Поля", "не те"]] },
      { kind: "p", drawing: true },
    ],
  }
}

function title(text: string): SampleParagraph {
  return { kind: "p", text, style: "Normal", align: "center", firstLineTwip: 0 }
}

function stylesXml(spec: SampleSpec): string {
  const font = spec.normal.themeMinor
    ? `<w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi"/>`
    : `<w:rFonts w:ascii="${escapeXml(spec.normal.font ?? "Times New Roman")}" w:hAnsi="${escapeXml(spec.normal.font ?? "Times New Roman")}" w:cs="${escapeXml(spec.normal.font ?? "Times New Roman")}"/>`
  const indent = spec.normal.firstLineTwip != null ? `<w:ind w:firstLine="${spec.normal.firstLineTwip}"/>` : ""
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="${spec.normal.before}" w:after="${spec.normal.after}" w:line="${spec.normal.line}" w:lineRule="auto"/>
      ${indent}
      <w:jc w:val="${spec.normal.align}"/>
    </w:pPr>
    <w:rPr>
      ${font}
      <w:sz w:val="${spec.normal.sizeHalfPoints}"/>
      <w:szCs w:val="${spec.normal.sizeHalfPoints}"/>
      <w:color w:val="000000"/>
      <w:lang w:val="ru-RU"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="240" w:after="120" w:line="360" w:lineRule="auto"/>
      <w:ind w:firstLine="0"/>
      <w:jc w:val="center"/>
      <w:outlineLvl w:val="0"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="28"/>
      <w:szCs w:val="28"/>
    </w:rPr>
  </w:style>
</w:styles>`
}

function documentXml(spec: SampleSpec, withFooter: boolean): string {
  const width = spec.pageWidth ?? A4.width
  const height = spec.pageHeight ?? A4.height
  const margins = spec.marginsTwip
  const footer = withFooter ? `<w:footerReference w:type="default" r:id="rId2"/>` : ""
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${spec.blocks.map((block) => blockXml(block)).join("\n")}
    <w:sectPr>
      ${footer}
      <w:pgSz w:w="${width}" w:h="${height}"/>
      <w:pgMar w:top="${margins.top}" w:right="${margins.right}" w:bottom="${margins.bottom}" w:left="${margins.left}" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`
}

function blockXml(block: SampleBlock): string {
  if (block.kind === "empty") return "<w:p/>"
  if (block.kind === "table") return tableXml(block.rows)
  return paragraphXml(block)
}

function paragraphXml(paragraph: SampleParagraph): string {
  const props: string[] = [`<w:pStyle w:val="${paragraph.style ?? "Normal"}"/>`]
  if (paragraph.firstLineTwip != null) props.push(`<w:ind w:firstLine="${paragraph.firstLineTwip}"/>`)
  if (paragraph.align) props.push(`<w:jc w:val="${paragraph.align}"/>`)
  const runProps: string[] = []
  if (paragraph.bold) runProps.push("<w:b/>")
  if (paragraph.font) {
    runProps.push(
      `<w:rFonts w:ascii="${escapeXml(paragraph.font)}" w:hAnsi="${escapeXml(paragraph.font)}" w:cs="${escapeXml(paragraph.font)}"/>`,
    )
  }
  if (paragraph.sizePt) runProps.push(`<w:sz w:val="${paragraph.sizePt * 2}"/>`)
  if (paragraph.color) runProps.push(`<w:color w:val="${escapeXml(paragraph.color)}"/>`)
  const runs: string[] = []
  if (paragraph.text) {
    runs.push(
      `<w:r>${runProps.length > 0 ? `<w:rPr>${runProps.join("")}</w:rPr>` : ""}<w:t xml:space="preserve">${escapeXml(paragraph.text)}</w:t></w:r>`,
    )
  }
  if (paragraph.pageBreak) runs.push(`<w:r><w:br w:type="page"/></w:r>`)
  if (paragraph.drawing) runs.push(drawingXml())
  return `<w:p><w:pPr>${props.join("")}</w:pPr>${runs.join("")}</w:p>`
}

function tableXml(rows: string[][]): string {
  const body = rows
    .map(
      (row) =>
        `<w:tr>${row
          .map(
            (cell) =>
              `<w:tc><w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(cell)}</w:t></w:r></w:p></w:tc>`,
          )
          .join("")}</w:tr>`,
    )
    .join("")
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr>${body}</w:tbl>`
}

function drawingXml(): string {
  return `<w:r><w:drawing>
    <wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
      <wp:extent cx="914400" cy="914400"/>
      <wp:docPr id="1" name="Рисунок"/>
      <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
          <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:blipFill>
              <a:blip r:embed="rId10"/>
            </pic:blipFill>
          </pic:pic>
        </a:graphicData>
      </a:graphic>
    </wp:inline>
  </w:drawing></w:r>`
}

function pageFooterXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr><w:jc w:val="center"/></w:pPr>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
  </w:p>
</w:ftr>`
}

function plainFooterXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>1</w:t></w:r></w:p>
</w:ftr>`
}

function themeXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office">
  <a:themeElements>
    <a:fontScheme name="Office">
      <a:majorFont><a:latin typeface="Calibri Light"/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/></a:minorFont>
    </a:fontScheme>
  </a:themeElements>
</a:theme>`
}

function contentTypes(footer: boolean): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  ${footer ? `<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>` : ""}
  <Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
</Types>`
}

function rootRels(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
}

function documentRels(footer: boolean, image: boolean): string {
  const parts = [
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>`,
  ]
  if (footer) {
    parts.push(
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>`,
    )
  }
  if (image) {
    parts.push(
      `<Relationship Id="rId10" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>`,
    )
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${parts.join("\n")}
</Relationships>`
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}
