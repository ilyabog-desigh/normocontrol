import { DOMParser } from "@xmldom/xmldom"

export type XmlElement = {
  localName: string | null
  textContent: string | null
  childNodes: ArrayLike<{ nodeType: number }>
  attributes: ArrayLike<{ localName: string; value: string }>
}

export function parseXml(xml: string): XmlElement {
  const document = new DOMParser({
    onError: () => {
      /* Word sometimes writes minor issues. The tree is still usable. */
    },
  }).parseFromString(xml, "application/xml")
  const root = document.documentElement as unknown as XmlElement | null
  if (!root) {
    throw new Error("Пустой XML внутри DOCX.")
  }
  const parserError = root.localName === "parsererror"
  if (parserError) {
    throw new Error("Не удалось разобрать XML документа.")
  }
  return root
}

export function elements(node: XmlElement): XmlElement[] {
  const result: XmlElement[] = []
  for (let index = 0; index < node.childNodes.length; index += 1) {
    const child = node.childNodes[index] as { nodeType: number }
    if (child.nodeType === 1) result.push(child as unknown as XmlElement)
  }
  return result
}

export function named(node: XmlElement | undefined, name: string): XmlElement[] {
  if (!node) return []
  return elements(node).filter((child) => child.localName === name)
}

export function first(node: XmlElement | undefined, name: string): XmlElement | undefined {
  return named(node, name)[0]
}

export function attr(node: XmlElement | undefined, name: string): string | undefined {
  if (!node) return undefined
  for (let index = 0; index < node.attributes.length; index += 1) {
    const attribute = node.attributes[index]
    if (attribute.localName === name) return attribute.value
  }
  return undefined
}

export function descendants(node: XmlElement, name: string): XmlElement[] {
  const result: XmlElement[] = []
  const visit = (current: XmlElement) => {
    for (const child of elements(current)) {
      if (child.localName === name) result.push(child)
      visit(child)
    }
  }
  visit(node)
  return result
}
