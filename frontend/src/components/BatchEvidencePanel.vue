<template>
  <section class="batch-evidence-desk" data-testid="batch-evidence-desk">
    <header class="be-head">
      <div>
        <h3>MathML 实读复核台账</h3>
        <p class="be-desc">
          以「MathML审查」为范围完成的批量复核，会钉住接班人实际打开读阅件时读到的数字与公式版本（含公式快照）。
          同一稿件中没有完成那次阅读的其他说明不会继承复核结果；之后再打开其他版本，原复核仍可按锁定的原实读内容复查。
        </p>
      </div>
    </header>

    <div v-if="evidenceRows.length" class="table-scroll">
      <table class="data-table" data-testid="batch-evidence-table">
        <thead>
          <tr>
            <th>批量记录</th><th>审批范围/结果/状态</th><th>稿件标识</th><th>实读数字</th><th>公式版本</th><th>实读时间</th><th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in evidenceRows" :key="item.batchRow.id" :data-testid="`batch-evidence-row-${item.batchRow.id}`"
            :data-mathml-entry="item.evidence.mathmlEntryId" :data-version="item.evidence.version" :data-numbers="item.evidence.numbers.join(' ')">
            <td>#{{ item.batchRow.id }}</td>
            <td>
              {{ item.batchRow['审批范围'] }} / {{ item.batchRow['审批结果'] }} /
              <span :data-testid="`batch-evidence-status-${item.batchRow.id}`">{{ item.batchRow.status }}</span>
            </td>
            <td data-testid="batch-evidence-manuscript-cell">{{ item.evidence.manuscript }}</td>
            <td><strong class="be-number" :data-testid="`batch-evidence-number-${item.batchRow.id}`">{{ item.evidence.numbers.join('、') || '—' }}</strong></td>
            <td><span class="version-chip" :data-testid="`batch-evidence-version-${item.batchRow.id}`">{{ item.evidence.versionLabel }}</span>
              <span class="entry-chip">MathML #{{ item.evidence.mathmlEntryId }}</span></td>
            <td>{{ formatTime(item.evidence.readAt) }}</td>
            <td class="row-actions">
              <button class="link" type="button" :data-testid="`batch-evidence-recheck-${item.batchRow.id}`" @click="selected = item.evidence; showModal = true">按原实读内容复查</button>
              <RouterLink class="link" :to="{ path: '/mathml', query: { readerEntry: String(item.evidence.mathmlEntryId), manuscript: item.evidence.manuscript } }"
                :data-testid="`batch-evidence-goto-reader-${item.batchRow.id}`">打开读阅件</RouterLink>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="be-empty" data-testid="batch-evidence-empty">
      暂无 MathML 实读复核凭证。请先在「MathML审查」的读阅件中按稿件查询并打开已批准说明，再以 MathML审查 为范围登记并完成批量审核。
    </p>

    <details class="be-receipts">
      <summary>查看 MathML 读阅件实读凭证流水（{{ receipts.length }}）</summary>
      <ul v-if="receipts.length" class="receipt-flow" data-testid="batch-read-receipt-flow">
        <li v-for="receipt in receipts" :key="receipt.receiptId" data-testid="batch-read-receipt"
          :data-entry-id="receipt.entryId" :data-version="receipt.version" :data-numbers="receipt.numbers.join(' ')">
          <span><strong>{{ receipt.manuscript }}</strong> · {{ receipt.versionLabel }} · 数字 {{ receipt.numbers.join('、') || '—' }} · MathML #{{ receipt.entryId }}</span>
          <span class="receipt-time">{{ formatTime(receipt.openedAt) }} · {{ receipt.reader }}</span>
        </li>
      </ul>
      <p v-else class="be-empty">还没有打开过任何 MathML 读阅件。</p>
    </details>

    <MathmlEvidenceModal v-model="showModal" :evidence="selected" />
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import MathmlEvidenceModal from '@/components/MathmlEvidenceModal.vue'
import { listBatchEvidence, listReadReceipts, type MathmlReviewEvidence, type MathmlReadReceipt } from '@/domain/mathml-reader'

const props = withDefaults(defineProps<{ tick?: number }>(), { tick: 0 })

const evidenceRows = ref(listBatchEvidence())
const receipts = ref<MathmlReadReceipt[]>(listReadReceipts().slice().reverse())
const showModal = ref(false)
const selected = ref<MathmlReviewEvidence | null>(null)

function refresh() {
  evidenceRows.value = listBatchEvidence()
  receipts.value = listReadReceipts().slice().reverse()
}

function formatTime(iso: string): string {
  const parsed = Date.parse(iso)
  return Number.isNaN(parsed) ? iso : new Date(parsed).toLocaleString('zh-CN', { hour12: false })
}

watch(() => props.tick, refresh)

onMounted(() => {
  refresh()
  // 跨标签页的本地台账变化时刷新。
  window.addEventListener('storage', refresh)
})
onUnmounted(() => window.removeEventListener('storage', refresh))
</script>

<style scoped>
.batch-evidence-desk { background: #fff; border: 1px solid var(--border, #cfdbd5); border-radius: 12px; padding: 16px 18px; margin: 16px 0; }
.be-head h3 { margin: 0 0 6px; font-size: 19px; }
.be-desc { margin: 0 0 12px; color: var(--muted, #50665e); font-size: 13px; line-height: 1.7; max-width: 980px; }
.be-number { color: #175849; font-size: 15px; }
.version-chip { background: #e7f0ff; color: #1d4ed8; border-radius: 999px; padding: 2px 9px; font-size: 12px; font-family: 'IBM Plex Mono', monospace; white-space: nowrap; }
.entry-chip { background: #eef2f7; color: #344e40; border-radius: 999px; padding: 2px 9px; font-size: 12px; font-family: 'IBM Plex Mono', monospace; white-space: nowrap; }
.be-empty { border: 1px dashed #9eafa4; border-radius: 10px; padding: 16px; color: var(--muted, #50665e); font-size: 13px; line-height: 1.7; background: #fafbfc; }
.be-receipts { margin-top: 14px; }
.be-receipts summary { cursor: pointer; font-size: 13px; color: #1f6feb; }
.receipt-flow { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.receipt-flow li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; border: 1px solid var(--border, #cfdbd5); border-radius: 8px; padding: 8px 10px; font-size: 12px; background: #fbfdfc; }
.receipt-time { color: var(--muted, #50665e); }
</style>
