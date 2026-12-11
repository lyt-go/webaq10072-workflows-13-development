/**
 * MathML 已批准说明的“读阅件”领域逻辑。
 *
 * 关键约束（交接场景）：
 * 1. 只有 status === '已确认' 的 MathML 记录能按稿件查询出来、能打开读阅件；
 *    待确认/草稿/已撤回的说明一律不进入已批准读阅列表。
 * 2. 同一个稿件可能存在多个已批准版本（先登记 42 的 v1，后审核通过 56 的 v2）。
 *    每次打开都按具体记录 id 锁定一份完整说明，并计算稿件内版本号与公式指纹，
 *    绝不能把同一稿件的两份公式拼接或互相顶替。
 * 3. 实际打开会追加一条“实读凭证”（只读台账，localStorage 持久化）。
 * 4. 批量审核（范围=MathML审查）登记时把当时实读的数字/版本/公式快照
 *    作为复核凭证钉在批量记录上；之后再打开别的版本不会改写这条凭证，
 *    同一稿件未被实读的另一说明也不能继承该复核结果。
 */

import { listRows, saveRows } from '@/data/local-store'
import { createEntry } from '@/api/local-service'
import type { ActionResult, EntryRow } from '@/data/types'
import { extractMathNumbers, mathmlFingerprint } from './mathml-sanitize'

export const MATHML_MODULE = 'mathml'
export const BATCH_MODULE = 'batch'
export const MATHML_SCOPE = 'MathML审查'
export const READS_STORAGE_KEY = 'inject-filter-desk:mathml-reads:v1'
/** 批量记录上存放复核凭证的字段（不在 batch 模块的常规表格列中）。 */
export const EVIDENCE_FIELD = '复核凭证'

export interface MathmlVersionRef {
  entryId: number
  manuscript: string
  /** 同一稿件内按登记顺序（id 升序）的版本号，如 v1 / v2。 */
  version: string
  versionNo: number
  /** 版本展示串：v1 · 指纹abcd1234。 */
  versionLabel: string
  fingerprint: string
  /** 公式中实际读到的数字，如 ['42']。 */
  numbers: string[]
  fragment: string
  status: string
  verdict: string
  editor: string
  registeredAt: string
  note: string
}

export interface MathmlReadReceipt extends MathmlVersionRef {
  receiptId: string
  openedAt: string
  reader: string
}

/** 钉在批量审核记录上的实读复核凭证（含公式快照，供以后按原内容复查）。 */
export interface MathmlReviewEvidence {
  kind: 'mathml-read'
  receiptId: string
  batchId?: number
  mathmlEntryId: number
  manuscript: string
  version: string
  versionLabel: string
  fingerprint: string
  numbers: string[]
  fragment: string
  readAt: string
  registeredAt: string
  reader: string
  scope: string
}

function newId(): string {
  const c = globalThis.crypto as Crypto | undefined
  if (c?.randomUUID) return c.randomUUID()
  return `read-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function nowIso(): string {
  return new Date().toISOString()
}

function manuscriptOf(row: EntryRow): string {
  return String(row['稿件标识'] ?? '').trim()
}

function fragmentOf(row: EntryRow): string {
  return String(row['公式片段'] ?? '')
}

/** 依据同一稿件的全部 MathML 记录计算某条记录的版本引用。 */
export function buildVersionRef(row: EntryRow, allRows: EntryRow[] = listRows(MATHML_MODULE)): MathmlVersionRef {
  const manuscript = manuscriptOf(row)
  const siblings = allRows
    .filter((item) => manuscriptOf(item) === manuscript)
    .sort((a, b) => Number(a.id) - Number(b.id))
  const versionNo = Math.max(1, siblings.findIndex((item) => Number(item.id) === Number(row.id)) + 1)
  const fragment = fragmentOf(row)
  const fingerprint = mathmlFingerprint(fragment)
  return {
    entryId: Number(row.id),
    manuscript,
    version: `v${versionNo}`,
    versionNo,
    versionLabel: `v${versionNo} · 指纹${fingerprint}`,
    fingerprint,
    numbers: extractMathNumbers(fragment),
    fragment,
    status: String(row.status ?? ''),
    verdict: String(row['安全判定'] ?? ''),
    editor: String(row['经手编辑'] ?? ''),
    registeredAt: String(row['登记日期'] ?? ''),
    note: String(row['备注'] ?? ''),
  }
}

/**
 * 按稿件标识查询“已批准”的 MathML 说明。
 * 只返回 status === '已确认' 的记录；待确认等状态在查询阶段就被排除。
 * 关键词做去空格的子串匹配；结果按记录 id 升序，每条都带自己的版本引用。
 */
export function queryApprovedByManuscript(keyword: string): MathmlVersionRef[] {
  const kw = keyword.trim()
  const rows = listRows(MATHML_MODULE)
  return rows
    .filter((row) => String(row.status ?? '') === '已确认')
    .filter((row) => !kw || manuscriptOf(row).includes(kw))
    .map((row) => buildVersionRef(row, rows))
    .sort((a, b) => a.entryId - b.entryId)
}

/** 按记录 id 取一条已批准说明；未确认或不存在时抛错（读阅件不得放行）。 */
export function getApprovedVersion(entryId: number): MathmlVersionRef {
  const row = listRows(MATHML_MODULE).find((item) => Number(item.id) === Number(entryId))
  if (!row) throw new Error(`没有找到编号为 ${entryId} 的 MathML 说明`)
  if (String(row.status ?? '') !== '已确认') {
    throw new Error(`MathML 说明 #${entryId} 当前状态为「${row.status}」，尚未确认，不能打开已批准读阅件`)
  }
  return buildVersionRef(row)
}

// ========== 实读凭证台账 ==========

export function listReadReceipts(): MathmlReadReceipt[] {
  if (typeof window === 'undefined' || !window.localStorage) return []
  const raw = window.localStorage.getItem(READS_STORAGE_KEY)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as MathmlReadReceipt[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveReadReceipts(receipts: MathmlReadReceipt[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  window.localStorage.setItem(READS_STORAGE_KEY, JSON.stringify(receipts))
}

/** 接班人实际打开读阅件时登记一条实读凭证，返回该凭证。 */
export function recordRead(entryId: number, reader = '接班人'): MathmlReadReceipt {
  const ref = getApprovedVersion(entryId)
  const receipt: MathmlReadReceipt = {
    ...ref,
    receiptId: newId(),
    openedAt: nowIso(),
    reader: reader.trim() || '接班人',
  }
  const receipts = listReadReceipts()
  receipts.push(receipt)
  saveReadReceipts(receipts)
  return receipt
}

export function getReadReceipt(receiptId: string): MathmlReadReceipt | null {
  return listReadReceipts().find((item) => item.receiptId === receiptId) ?? null
}

/** 取某稿件最近一次实读凭证（批量复核登记时用于自动挂钩）。 */
export function latestReceiptForManuscript(manuscript: string): MathmlReadReceipt | null {
  const kw = manuscript.trim()
  const matches = listReadReceipts()
    .filter((item) => item.manuscript === kw || (kw && item.manuscript.includes(kw)))
    .sort((a, b) => a.openedAt.localeCompare(b.openedAt))
  return matches.length ? matches[matches.length - 1] : null
}

export function evidenceFromReceipt(receipt: MathmlReadReceipt, batchId?: number): MathmlReviewEvidence {
  return {
    kind: 'mathml-read',
    receiptId: receipt.receiptId,
    batchId,
    mathmlEntryId: receipt.entryId,
    manuscript: receipt.manuscript,
    version: receipt.version,
    versionLabel: receipt.versionLabel,
    fingerprint: receipt.fingerprint,
    numbers: [...receipt.numbers],
    fragment: receipt.fragment,
    readAt: receipt.openedAt,
    registeredAt: nowIso(),
    reader: receipt.reader,
    scope: MATHML_SCOPE,
  }
}

/** 把实读复核凭证钉到指定批量审核记录上（写入 batch 行的隐藏字段，随 entries 持久化）。 */
export function attachEvidenceToBatch(batchId: number, evidence: MathmlReviewEvidence): void {
  const rows = listRows(BATCH_MODULE)
  const index = rows.findIndex((row) => Number(row.id) === Number(batchId))
  if (index < 0) throw new Error(`没有找到编号为 ${batchId} 的批量审核记录`)
  const next = [...rows]
  next[index] = { ...next[index], [EVIDENCE_FIELD]: JSON.stringify(evidence) }
  saveRows(BATCH_MODULE, next)
}

/** 读取批量记录上的复核凭证；没有则返回 null。 */
export function getBatchEvidence(row: EntryRow): MathmlReviewEvidence | null {
  const raw = row[EVIDENCE_FIELD]
  if (typeof raw !== 'string' || raw === '') return null
  try {
    const parsed = JSON.parse(raw) as MathmlReviewEvidence
    if (!parsed || parsed.kind !== 'mathml-read' || typeof parsed.mathmlEntryId !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

/** 列出所有带 MathML 实读凭证的批量审核记录（台账/列表核对用）。 */
export function listBatchEvidence(): { batchRow: EntryRow; evidence: MathmlReviewEvidence }[] {
  return listRows(BATCH_MODULE)
    .map((batchRow) => ({ batchRow, evidence: getBatchEvidence(batchRow) }))
    .filter((item): item is { batchRow: EntryRow; evidence: MathmlReviewEvidence } => item.evidence !== null)
    .sort((a, b) => Number(a.batchRow.id) - Number(b.batchRow.id))
}

/** 查找某条 MathML 说明是否已被某条批量复核引用（用于结果上的“已纳入复核”标记）。 */
export function findEvidenceForMathmlEntry(entryId: number): { batchRow: EntryRow; evidence: MathmlReviewEvidence } | null {
  return listBatchEvidence().find((item) => item.evidence.mathmlEntryId === Number(entryId)) ?? null
}

/**
 * 通用批量登记表单提交后调用：若审批范围是 MathML审查 且稿件有实读凭证，
 * 把最近一次实读（即接班人实际打开的那个版本）挂到新建的批量记录上。
 * 之后再打开同稿件的其他版本不会影响这条凭证。
 */
export function linkLatestReceiptToBatch(batchId: number, manuscript?: string): MathmlReviewEvidence | null {
  const receipt = manuscript ? latestReceiptForManuscript(manuscript) : listReadReceipts().slice(-1)[0] ?? null
  if (!receipt) return null
  const evidence = evidenceFromReceipt(receipt, batchId)
  attachEvidenceToBatch(batchId, evidence)
  return evidence
}

export interface RegisterBatchResult {
  batchId: number
  result: ActionResult
  evidence: MathmlReviewEvidence
}

/**
 * 读阅件内“登记本次 MathML 批量复核”：用本次实读凭证预填一条
 * 审批范围=MathML审查 的批量审核记录（草稿），并把凭证钉在该记录上。
 * 接班人随后到批量审核列表执行「批量审核」即可完成复核。
 */
export function registerBatchReviewFromReceipt(receiptId: string): RegisterBatchResult {
  const receipt = getReadReceipt(receiptId)
  if (!receipt) throw new Error('实读凭证不存在，请先打开读阅件')
  const values: Record<string, string> = {
    审批范围: MATHML_SCOPE,
    审批结果: '通过',
    审批时刻: nowIso(),
    稿件标识: receipt.manuscript,
    经手编辑: receipt.reader,
    登记日期: new Date().toISOString().slice(0, 10),
    备注: `MathML审查实读复核：读到数字 ${receipt.numbers.join('、') || '—'}；公式版本 ${receipt.versionLabel}（MathML记录 #${receipt.entryId}）；读阅凭证 ${receipt.receiptId.slice(0, 8)}`,
  }
  const result = createEntry(BATCH_MODULE, values)
  if (!result.ok || result.id === undefined) throw new Error(result.message || '批量复核登记失败')
  const evidence = evidenceFromReceipt(receipt, result.id)
  attachEvidenceToBatch(result.id, evidence)
  return { batchId: result.id, result, evidence }
}
