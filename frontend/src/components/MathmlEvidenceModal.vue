<template>
  <div v-if="modelValue && evidence" class="modal-backdrop" data-testid="batch-evidence-modal" @click.self="close">
    <div class="modal evidence-modal" role="dialog" aria-modal="true" aria-label="MathML 实读复核凭证">
      <header class="evidence-head">
        <h3>MathML 实读复核凭证（原实读版本快照）</h3>
        <button class="link" type="button" data-testid="batch-evidence-close" @click="close">关闭</button>
      </header>

      <p class="evidence-lock-note" data-testid="batch-evidence-lock-note">
        本凭证锁定批量复核登记时接班人实际打开的公式版本；之后再打开同一稿件的其他版本不会改写本凭证。
      </p>

      <dl class="evidence-meta" data-testid="batch-evidence-meta">
        <dt>批量记录编号</dt><dd data-testid="batch-evidence-batch-id">#{{ evidence.batchId ?? '—' }}</dd>
        <dt>稿件标识</dt><dd data-testid="batch-evidence-manuscript">{{ evidence.manuscript }}</dd>
        <dt>实读数字</dt><dd data-testid="batch-evidence-numbers" class="evidence-numbers">{{ evidence.numbers.join('、') || '—' }}</dd>
        <dt>公式版本</dt><dd data-testid="batch-evidence-version">{{ evidence.versionLabel }}</dd>
        <dt>MathML 记录</dt><dd data-testid="batch-evidence-entry-id">#{{ evidence.mathmlEntryId }}</dd>
        <dt>实读时间</dt><dd>{{ formatTime(evidence.readAt) }}</dd>
        <dt>接班人</dt><dd>{{ evidence.reader }}</dd>
        <dt>读阅凭证</dt><dd class="evidence-receipt-id">{{ evidence.receiptId }}</dd>
      </dl>

      <h4>当时实读的公式（按快照重新渲染）</h4>
      <div data-testid="batch-evidence-formula-wrap" :data-entry-id="evidence.mathmlEntryId" :data-version="evidence.version" :data-manuscript="evidence.manuscript">
        <MathmlFormula :fragment="evidence.fragment" />
      </div>

      <details class="evidence-source">
        <summary>查看锁定的公式原文</summary>
        <pre data-testid="batch-evidence-source">{{ evidence.fragment }}</pre>
      </details>

      <div class="page-actions evidence-actions">
        <RouterLink class="btn" :to="{ path: '/mathml', query: { readerEntry: String(evidence.mathmlEntryId), manuscript: evidence.manuscript } }"
          data-testid="batch-evidence-open-reader">打开该版本读阅件</RouterLink>
        <button class="btn primary" type="button" @click="close">完成复查</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import MathmlFormula from '@/components/MathmlFormula.vue'
import type { MathmlReviewEvidence } from '@/domain/mathml-reader'

defineProps<{ modelValue: boolean; evidence: MathmlReviewEvidence | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

function close() { emit('update:modelValue', false) }
function formatTime(iso: string): string {
  const parsed = Date.parse(iso)
  return Number.isNaN(parsed) ? iso : new Date(parsed).toLocaleString('zh-CN', { hour12: false })
}
</script>

<style scoped>
.evidence-modal { width: min(760px, 100%); }
.evidence-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.evidence-head h3 { margin: 0; font-size: 18px; }
.evidence-lock-note { background: #eef6ff; border: 1px solid #cfe2ff; color: #1d4ed8; border-radius: 8px; padding: 8px 10px; font-size: 12px; line-height: 1.6; }
.evidence-meta { display: grid; grid-template-columns: 96px 1fr; gap: 6px 12px; font-size: 13px; margin: 12px 0; }
.evidence-meta dt { color: var(--muted); }
.evidence-meta dd { margin: 0; word-break: break-all; }
.evidence-numbers { font-weight: 700; color: #175849; font-size: 15px; }
.evidence-receipt-id { font-family: monospace; font-size: 11px; color: var(--muted); }
.evidence-source pre { white-space: pre-wrap; word-break: break-all; background: #0f172a; color: #e2e8f0; padding: 10px; border-radius: 8px; font-size: 12px; max-height: 180px; overflow: auto; }
.evidence-actions { margin-top: 14px; }
</style>
