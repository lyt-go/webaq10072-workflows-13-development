<template>
  <section class="mathml-reader-desk" data-testid="mathml-reader-desk" :data-standalone="standalone">
    <header class="reader-desk-head">
      <div>
        <h3>MathML 读阅件</h3>
        <p class="reader-desc">
          接班人按稿件标识查询<b>已批准</b>的数学说明并打开读阅件：公式以真实 MathML 排版渲染，普通数字与允许的数学排版可直接阅读；
          尚未确认（待审/草稿/撤回）的说明不会进入已批准读阅列表。同一稿件存在多个版本时，每次打开只取查询结果中指定的那一份，稿件与公式版本可逐项核对，不会拼接。
        </p>
      </div>
    </header>

    <form class="reader-query-bar" data-testid="mathml-reader-query-form" @submit.prevent="runQuery">
      <label class="reader-query-field">
        <span>按稿件查询</span>
        <input
          v-model="keyword"
          name="manuscript"
          type="text"
          data-testid="mathml-reader-manuscript-input"
          placeholder="输入稿件标识，例如 MATH-ROUTE-4256"
          :disabled="querying"
        />
      </label>
      <label class="reader-desk-field">
        <span>接班席（可选）</span>
        <input v-model="readerName" type="text" data-testid="mathml-reader-desk-input" placeholder="接班人" />
      </label>
      <button class="btn primary" type="submit" data-testid="mathml-reader-query" :disabled="querying">
        {{ querying ? '查询中…' : '查询已批准读阅件' }}
      </button>
      <button class="btn ghost" type="button" data-testid="mathml-reader-query-reset" @click="resetQuery">清空</button>
    </form>

    <p v-if="panelError" class="error-text reader-panel-error" data-testid="mathml-reader-error">{{ panelError }}</p>

    <div v-if="queried" class="reader-results-wrap">
      <div class="reader-results-head">
        <h4>查询结果（仅已确认版本）</h4>
        <span class="reader-result-count" data-testid="mathml-reader-result-count">{{ results.length }} 份已批准说明</span>
      </div>

      <div v-if="results.length" class="reader-results" data-testid="mathml-reader-results">
        <article
          v-for="ref in results"
          :key="ref.entryId"
          class="reader-result-card"
          :data-testid="`mathml-reader-result-${ref.entryId}`"
          :data-entry-id="ref.entryId"
          :data-manuscript="ref.manuscript"
          :data-version="ref.version"
          :data-numbers="ref.numbers.join(' ')"
        >
          <div class="reader-result-info">
            <p class="reader-result-line" :data-testid="`mathml-reader-result-manuscript-${ref.entryId}`">
              <span class="rl-label">稿件标识</span><strong>{{ ref.manuscript || '—' }}</strong>
            </p>
            <p class="reader-result-line" :data-testid="`mathml-reader-result-version-${ref.entryId}`">
              <span class="rl-label">公式版本</span><span class="version-chip">{{ ref.versionLabel }}</span>
              <span class="entry-chip">记录 #{{ ref.entryId }}</span>
            </p>
            <p class="reader-result-line" :data-testid="`mathml-reader-result-numbers-${ref.entryId}`">
              <span class="rl-label">公式数字</span>
              <span class="number-chips">
                <span v-for="n in ref.numbers" :key="n" class="number-chip" :data-number="n">{{ n }}</span>
                <span v-if="!ref.numbers.length" class="muted">未识别到数字</span>
              </span>
            </p>
            <p class="reader-result-line">
              <span class="rl-label">安全判定</span>
              <span :class="ref.verdict === '安全' ? 'pass-tag' : ref.verdict === '危险' ? 'fail-tag' : 'warn-tag'">{{ ref.verdict || '—' }}</span>
              <span class="status-tag">已确认</span>
              <span v-if="evidenceByEntry.get(ref.entryId)" class="pass-tag" :data-testid="`mathml-reader-linked-badge-${ref.entryId}`">
                已纳入批量复核 #{{ evidenceByEntry.get(ref.entryId)?.batchId }}
              </span>
            </p>
          </div>
          <div class="reader-result-preview">
            <MathmlFormula :fragment="ref.fragment" compact />
          </div>
          <div class="reader-result-actions">
            <RouterLink
              class="link reader-route-link"
              :to="{ path: '/mathml-reader', query: { entry: String(ref.entryId), manuscript: ref.manuscript } }"
              :data-testid="`mathml-reader-route-${ref.entryId}`"
            >独立页面打开</RouterLink>
            <button
              class="btn primary"
              type="button"
              :data-testid="`mathml-open-reader-${ref.entryId}`"
              :aria-label="`打开稿件 ${ref.manuscript} 的 ${ref.version} 读阅件`"
              @click="openEntry(ref.entryId)"
            >打开读阅件</button>
          </div>
        </article>
      </div>
      <div v-else class="reader-empty" data-testid="mathml-reader-empty">
        没有找到该稿件下<b>已批准</b>的 MathML 说明。待确认、草稿或已撤回的说明不能进入已批准读阅件，请先在 MathML 审查清单完成审查确认。
      </div>
    </div>

    <section v-if="receipts.length" class="read-receipts" data-testid="mathml-read-receipts">
      <h4>实读凭证台账（本机留存）</h4>
      <ul class="receipt-list">
        <li v-for="receipt in receipts" :key="receipt.receiptId" class="receipt-item" data-testid="mathml-read-receipt"
          :data-entry-id="receipt.entryId" :data-version="receipt.version" :data-numbers="receipt.numbers.join(' ')">
          <span class="receipt-main">
            <strong>{{ receipt.manuscript }}</strong>
            <span class="version-chip">{{ receipt.versionLabel }}</span>
            <span class="number-chips">
              <span v-for="n in receipt.numbers" :key="n" class="number-chip">{{ n }}</span>
            </span>
          </span>
          <span class="receipt-meta">{{ formatTime(receipt.openedAt) }} · {{ receipt.reader }} · 记录 #{{ receipt.entryId }}</span>
          <button class="link" type="button" :data-testid="`mathml-read-reopen-${receipt.entryId}`" @click="openEntry(receipt.entryId)">重新打开该版本</button>
        </li>
      </ul>
    </section>

    <!-- 读阅件弹窗：一次只呈现一份完整的已批准说明 -->
    <div v-if="active" class="modal-backdrop" data-testid="mathml-reader-modal" @click.self="closeReader">
      <article class="modal mathml-reader-modal" role="dialog" aria-modal="true" aria-label="MathML 已批准说明读阅件" data-testid="mathml-reader"
        :data-entry-id="active.entryId" :data-version="active.version" :data-manuscript="active.manuscript" :data-numbers="active.numbers.join(' ')">
        <header class="reader-modal-head">
          <div>
            <h3>MathML 读阅件 · 已批准说明</h3>
            <p class="reader-modal-sub">请核对稿件标识与公式版本；本读阅件仅包含下面这一份说明，不与同稿件其他版本拼接。</p>
          </div>
          <button class="btn ghost" type="button" data-testid="mathml-reader-close" @click="closeReader">关闭读阅件</button>
        </header>

        <dl class="reader-meta-grid">
          <dt>稿件标识</dt>
          <dd data-testid="mathml-reader-manuscript">{{ active.manuscript || '—' }}</dd>
          <dt>公式版本</dt>
          <dd data-testid="mathml-reader-version"><strong>{{ active.versionLabel }}</strong></dd>
          <dt>MathML 记录编号</dt>
          <dd data-testid="mathml-reader-entry-id">#{{ active.entryId }}</dd>
          <dt>公式数字</dt>
          <dd data-testid="mathml-reader-numbers" class="number-chips">
            <span v-for="n in active.numbers" :key="n" class="number-chip large" :data-number="n">{{ n }}</span>
            <span v-if="!active.numbers.length" class="muted">未识别到数字</span>
          </dd>
          <dt>审查信息</dt>
          <dd>{{ active.verdict || '—' }} ｜ 嵌套标签见公式来源 ｜ {{ active.editor || '未知编辑' }} ｜ 登记 {{ active.registeredAt || '—' }}</dd>
          <dt>打开时间 / 接班人</dt>
          <dd>{{ formatTime(active.openedAt) }} ｜ {{ active.reader }}</dd>
        </dl>

        <div class="reader-formula-block">
          <h4>公式排版（实际 MathML 节点）</h4>
          <div data-testid="mathml-reader-formula" :data-entry-id="active.entryId" :data-version="active.version" :data-manuscript="active.manuscript" :data-numbers="active.numbers.join(' ')">
            <MathmlFormula :fragment="active.fragment" />
          </div>
        </div>

        <details class="reader-source-details">
          <summary>核对公式原文（清单中显示的原始片段）</summary>
          <pre class="reader-source-pre" data-testid="mathml-reader-source">{{ active.fragment }}</pre>
          <p class="reader-note" v-if="active.note">备注：{{ active.note }}</p>
        </details>

        <p v-if="registerNotice" class="register-notice" data-testid="mathml-reader-register-notice">{{ registerNotice }}</p>
        <p v-if="registerError" class="error-text" data-testid="mathml-reader-register-error">{{ registerError }}</p>

        <footer class="reader-modal-actions">
          <button class="btn primary" type="button" data-testid="mathml-reader-register-batch" :disabled="registering" @click="registerBatch">
            {{ registering ? '登记中…' : '以本次实读登记 MathML 批量复核' }}
          </button>
          <RouterLink class="btn" to="/batch" data-testid="mathml-reader-goto-batch">前往批量审核列表</RouterLink>
          <button class="btn" type="button" data-testid="mathml-reader-modal-close" @click="closeReader">完成阅读</button>
        </footer>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import MathmlFormula from '@/components/MathmlFormula.vue'
import {
  listBatchEvidence,
  listReadReceipts,
  queryApprovedByManuscript,
  recordRead,
  registerBatchReviewFromReceipt,
  type MathmlReadReceipt,
  type MathmlVersionRef,
} from '@/domain/mathml-reader'

const route = useRoute()

withDefaults(defineProps<{ standalone?: boolean }>(), { standalone: false })

const keyword = ref('')
const readerName = ref('')
const querying = ref(false)
const queried = ref(false)
const results = ref<MathmlVersionRef[]>([])
const panelError = ref('')
const active = ref<MathmlReadReceipt | null>(null)
const receipts = ref<MathmlReadReceipt[]>([])
const evidenceByEntry = ref<Map<number, { batchId: number }>>(new Map())
const registering = ref(false)
const registerNotice = ref('')
const registerError = ref('')

function refreshReceipts() {
  receipts.value = listReadReceipts().slice().reverse()
  const map = new Map<number, { batchId: number }>()
  for (const item of listBatchEvidence()) {
    map.set(item.evidence.mathmlEntryId, { batchId: Number(item.batchRow.id) })
  }
  evidenceByEntry.value = map
}

function runQuery() {
  panelError.value = ''
  querying.value = true
  try {
    results.value = queryApprovedByManuscript(keyword.value)
    queried.value = true
    refreshReceipts()
  } catch (error) {
    panelError.value = error instanceof Error ? error.message : '查询失败'
  } finally {
    querying.value = false
  }
}

function resetQuery() {
  keyword.value = ''
  results.value = []
  queried.value = false
  panelError.value = ''
}

function openEntry(entryId: number) {
  panelError.value = ''
  registerNotice.value = ''
  registerError.value = ''
  try {
    active.value = recordRead(entryId, readerName.value || '接班人')
    refreshReceipts()
  } catch (error) {
    active.value = null
    panelError.value = error instanceof Error ? error.message : '读阅件无法打开'
  }
}

function closeReader() {
  active.value = null
  registerNotice.value = ''
  registerError.value = ''
  refreshReceipts()
}

function registerBatch() {
  if (!active.value) return
  registering.value = true
  registerError.value = ''
  registerNotice.value = ''
  try {
    const outcome = registerBatchReviewFromReceipt(active.value.receiptId)
    registerNotice.value = `已按本次实读内容登记批量复核记录 #${outcome.batchId}：范围「MathML审查」，实读数字 ${outcome.evidence.numbers.join('、') || '—'}，版本 ${outcome.evidence.versionLabel}。请到「批量审核」列表对该记录执行「批量审核」完成本次复核；凭证已锁定，之后打开其他版本不会改变它。`
    refreshReceipts()
  } catch (error) {
    registerError.value = error instanceof Error ? error.message : '批量复核登记失败'
  } finally {
    registering.value = false
  }
}

function formatTime(iso: string): string {
  const parsed = Date.parse(iso)
  return Number.isNaN(parsed) ? iso : new Date(parsed).toLocaleString('zh-CN', { hour12: false })
}

function firstQueryString(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0]
  return undefined
}

onMounted(() => {
  refreshReceipts()
  const routeEntry = firstQueryString(route.query.readerEntry)
    ?? firstQueryString(route.query.entry)
    ?? (typeof route.params.entryId === 'string' ? route.params.entryId : undefined)
  const deepManuscript = firstQueryString(route.query.manuscript)
  if (deepManuscript) keyword.value = deepManuscript
  if (routeEntry) {
    const id = Number(routeEntry)
    if (Number.isFinite(id)) {
      // 深链打开：先按稿件跑一次查询，保证结果列表与打开的是同一批已批准版本。
      if (keyword.value) {
        try {
          results.value = queryApprovedByManuscript(keyword.value)
          queried.value = true
        } catch { /* 忽略查询失败，打开时会给出明确错误 */ }
      }
      openEntry(id)
    }
  }
})
</script>

<style scoped>
.mathml-reader-desk {
  background: #fff;
  border: 1px solid var(--border, #cfdbd5);
  border-radius: 12px;
  padding: 16px 18px;
  margin: 16px 0;
}
.reader-desk-head h3 { margin: 0 0 6px; font-size: 19px; }
.reader-desc { margin: 0; color: var(--muted, #50665e); font-size: 13px; line-height: 1.7; max-width: 920px; }
.reader-query-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; margin: 14px 0 6px; }
.reader-query-field, .reader-desk-field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted, #50665e); }
.reader-query-field input, .reader-desk-field input { border: 1px solid #9eafa4; border-radius: 6px; padding: 8px; font: inherit; min-width: 260px; }
.reader-desk-field input { min-width: 140px; }
.reader-panel-error { margin: 8px 0; }
.reader-results-head { display: flex; justify-content: space-between; align-items: baseline; margin: 14px 0 8px; }
.reader-results-head h4 { margin: 0; font-size: 15px; }
.reader-result-count { font-size: 12px; color: var(--muted, #50665e); }
.reader-results { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px; }
.reader-result-card { border: 1px solid var(--border, #cfdbd5); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 10px; background: #fbfdfc; }
.reader-result-line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 4px 0; font-size: 13px; }
.rl-label { color: var(--muted, #50665e); font-size: 12px; min-width: 56px; }
.version-chip { background: #e7f0ff; color: #1d4ed8; border-radius: 999px; padding: 2px 9px; font-size: 12px; font-family: 'IBM Plex Mono', monospace; }
.entry-chip { background: #eef2f7; color: #344e40; border-radius: 999px; padding: 2px 9px; font-size: 12px; font-family: 'IBM Plex Mono', monospace; }
.status-tag { background: #dcfce7; color: #166534; border-radius: 999px; padding: 2px 9px; font-size: 11px; }
.number-chips { display: inline-flex; flex-wrap: wrap; gap: 4px; }
.number-chip { background: #173c32; color: #dce9cc; border-radius: 6px; padding: 1px 8px; font-family: 'IBM Plex Mono', monospace; font-size: 13px; font-weight: 700; }
.number-chip.large { font-size: 18px; padding: 2px 12px; }
.muted { color: var(--muted, #50665e); }
.reader-result-preview { border: 1px dashed var(--border, #cfdbd5); border-radius: 8px; background: #fff; padding: 8px; min-height: 56px; display: flex; align-items: center; justify-content: center; }
.reader-result-preview :deep(.mathml-render) { border: none; padding: 6px; }
.reader-result-actions { display: flex; justify-content: flex-end; align-items: center; gap: 14px; }
.reader-route-link { font-size: 13px; white-space: nowrap; }
.reader-empty { border: 1px dashed #9eafa4; border-radius: 10px; padding: 18px; color: var(--muted, #50665e); font-size: 13px; line-height: 1.7; background: #fafbfc; }
.read-receipts { margin-top: 18px; border-top: 1px solid var(--border, #cfdbd5); padding-top: 12px; }
.read-receipts h4 { margin: 0 0 8px; font-size: 15px; }
.receipt-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.receipt-item { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; border: 1px solid var(--border, #cfdbd5); border-radius: 8px; padding: 8px 10px; font-size: 12px; background: #fbfdfc; }
.receipt-main { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.receipt-meta { color: var(--muted, #50665e); }
.receipt-item .link { margin-left: auto; }
.mathml-reader-modal { width: min(820px, 100%); }
.reader-modal-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.reader-modal-head h3 { margin: 0 0 4px; font-size: 19px; }
.reader-modal-sub { margin: 0; color: var(--muted, #50665e); font-size: 12px; line-height: 1.6; }
.reader-meta-grid { display: grid; grid-template-columns: 110px 1fr; gap: 8px 12px; margin: 14px 0; font-size: 13px; }
.reader-meta-grid dt { color: var(--muted, #50665e); }
.reader-meta-grid dd { margin: 0; word-break: break-all; }
.reader-formula-block h4 { margin: 12px 0 6px; font-size: 14px; }
.reader-source-details { margin-top: 12px; }
.reader-source-details summary { cursor: pointer; font-size: 13px; color: #1f6feb; }
.reader-source-pre { white-space: pre-wrap; word-break: break-all; background: #0f172a; color: #e2e8f0; padding: 10px 12px; border-radius: 8px; font-size: 12px; line-height: 1.6; max-height: 200px; overflow: auto; }
.reader-note { font-size: 12px; color: var(--muted, #50665e); }
.register-notice { background: #e7f6ec; border: 1px solid #b7e0c4; color: #166534; border-radius: 8px; padding: 10px 12px; font-size: 12px; line-height: 1.7; margin: 12px 0 0; }
.reader-modal-actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end; margin-top: 16px; }
@media (max-width: 720px) {
  .reader-query-field input { min-width: 0; width: 100%; }
  .reader-query-bar label { width: 100%; }
  .reader-meta-grid { grid-template-columns: 88px 1fr; }
}
</style>
