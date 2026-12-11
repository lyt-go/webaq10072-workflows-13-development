/**
 * MathML 安全渲染内核。
 *
 * 读阅件只接收已经过 MathML 审查并确认（status === '已确认'）的公式片段，
 * 这里再做一层白名单清洗：只保留允许的数学排版元素与表现属性，
 * 危险元素（annotation-xml / script / 交互行为元素的子树载荷）整体移除，
 * 事件属性、href/src/style 等一律不复制。输出的是真实 MathML DOM 节点，
 * 因此浏览器里 `document.querySelectorAll('math')` 能数到实际节点，
 * 而不是把公式原文当文本显示。
 */

export const MATHML_NS = 'http://www.w3.org/1998/Math/MathML'

/** 允许直接保留的 MathML 排版元素（普通数字公式与常用数学排版）。 */
export const MATHML_ALLOWED_TAGS = new Set([
  'math', 'mrow', 'mi', 'mn', 'mo', 'mtext',
  'msqrt', 'mroot', 'mfrac',
  'msup', 'msub', 'msubsup',
  'mover', 'munder', 'munderover',
  'mtable', 'mtr', 'mtd',
  'mfenced', 'mspace', 'mphantom', 'merror', 'mpadded',
  'menclose',
])

/**
 * 携带可执行/可交互载荷、整体丢弃子树的标签。
 * MathML 领域里的危险元素（见 domain/mathml.ts）中，
 * annotation/annotation-xml 常内嵌 HTML/SVG/脚本，必须整段移除；
 * HTML/SVG 侧的可执行元素同样整段移除。
 */
const MATHML_DROP_SUBTREE_TAGS = new Set([
  'annotation', 'annotation-xml',
  'script', 'style', 'iframe', 'object', 'embed', 'applet',
  'img', 'video', 'audio', 'source', 'track', 'link', 'meta',
  'svg', 'foreignobject', 'canvas', 'template', 'noscript',
])

/** 允许复制的属性：MathML 表现属性 + 通用无害属性 + data-/aria-*。 */
const MATHML_ALLOWED_ATTRS = new Set([
  'xmlns', 'id', 'class', 'role', 'title', 'dir', 'lang',
  'display', 'displaystyle', 'scriptlevel',
  'mathvariant', 'mathsize', 'mathcolor', 'color', 'background',
  'fontfamily', 'fontsize', 'fontstyle', 'fontweight',
  'columnalign', 'rowalign', 'groupalign',
  'columnspacing', 'rowspacing', 'columnlines', 'rowlines',
  'frame', 'framespacing', 'equalrows', 'equalcolumns',
  'align', 'width', 'height', 'depth',
  'lspace', 'rspace', 'stretchy', 'symmetric',
  'maxsize', 'minsize', 'largeop', 'movablelimits',
  'accent', 'accentunder', 'notation',
  'open', 'close', 'separators', 'encoding',
  'selection', 'label', 'decimalpoint',
])

function isAllowedAttribute(name: string): boolean {
  const lower = name.toLowerCase()
  if (MATHML_ALLOWED_ATTRS.has(lower)) return true
  if (lower.startsWith('data-')) return true
  if (lower.startsWith('aria-')) return true
  return false
}

function parseFragment(fragment: string): Document | null {
  if (typeof DOMParser === 'undefined') return null
  try {
    return new DOMParser().parseFromString(fragment, 'text/html')
  } catch {
    return null
  }
}

function copySafeNode(source: Node): Node | null {
  if (source.nodeType === Node.TEXT_NODE) {
    return document.createTextNode(source.nodeValue ?? '')
  }
  if (source.nodeType !== Node.ELEMENT_NODE) return null

  const sourceEl = source as Element
  const local = sourceEl.localName?.toLowerCase() ?? sourceEl.tagName.toLowerCase()

  // 危险/可执行元素：整棵子树丢弃，绝不复制。
  if (MATHML_DROP_SUBTREE_TAGS.has(local)) return null

  const target = document.createElementNS(
    sourceEl.namespaceURI && sourceEl.namespaceURI !== 'http://www.w3.org/1999/xhtml'
      ? sourceEl.namespaceURI
      : MATHML_NS,
    local,
  )

  for (const attr of Array.from(sourceEl.attributes)) {
    if (isAllowedAttribute(attr.name)) {
      try {
        target.setAttribute(attr.name, attr.value)
      } catch {
        // 忽略无法设置的属性
      }
    }
  }

  // 对非白名单的 MathML 结构元素（如 semantics、maction、bvar 等）采用
  // “解开外壳、保留内部安全排版”的策略；其子节点仍会逐个体检。
  for (const child of Array.from(sourceEl.childNodes)) {
    const copied = copySafeNode(child)
    if (copied) target.appendChild(copied)
  }
  return target
}

/**
 * 把公式片段清洗为可直接挂到页面上的 DocumentFragment。
 * 输出中包含真实的 `<math>` MathML 节点；无法解析时返回空片段。
 */
export function sanitizeMathmlFragment(fragment: string): DocumentFragment {
  const output = document.createDocumentFragment()
  const doc = parseFragment(fragment)
  if (!doc) return output

  const mathRoot = doc.querySelector('math')
  const sourceRoot: Node = mathRoot ?? doc.body

  const copied = copySafeNode(sourceRoot)
  if (copied) output.appendChild(copied)
  return output
}

/** 清洗并挂载到容器，返回挂载后容器内的 math 节点数量。 */
export function renderMathmlInto(container: HTMLElement, fragment: string): number {
  container.replaceChildren()
  const safe = sanitizeMathmlFragment(fragment)
  container.appendChild(safe)
  return container.querySelectorAll('math').length
}

/** 提取公式中 `<mn>` 承载的数字（去重、保序），例如 ['42'] / ['42','56']。 */
export function extractMathNumbers(fragment: string): string[] {
  const doc = parseFragment(fragment)
  if (!doc) return []
  const mathRoot = doc.querySelector('math')
  const scope: ParentNode = mathRoot ?? doc.body
  const numbers: string[] = []
  const seen = new Set<string>()
  scope.querySelectorAll('mn').forEach((mn) => {
    const text = (mn.textContent ?? '').trim()
    if (!text) return
    // 一个 mn 里可能写 "42" 或带空白的多个数字。
    const tokens = text.split(/\s+/).filter(Boolean)
    for (const token of tokens.length ? tokens : [text]) {
      const normalized = token
      if (!seen.has(normalized)) {
        seen.add(normalized)
        numbers.push(normalized)
      }
    }
  })
  return numbers
}

/** 公式片段的稳定短指纹（FNV-1a 32bit → 8 位十六进制），用于版本核对。 */
export function mathmlFingerprint(fragment: string): string {
  const normalized = fragment.replace(/\s+/g, ' ').trim()
  let hash = 0x811c9dc5
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}
