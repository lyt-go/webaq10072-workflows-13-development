<template>
  <td v-if="evidence" class="batch-evidence-cell" :data-testid="`batch-evidence-cell-${row.id}`"
    :data-mathml-entry="evidence.mathmlEntryId" :data-version="evidence.version" :data-numbers="evidence.numbers.join(' ')">
    <span class="evidence-summary">
      <strong>数字 {{ evidence.numbers.join('、') || '—' }}</strong>
      <span class="evidence-version">{{ evidence.versionLabel }}</span>
      <span class="evidence-entry">MathML #{{ evidence.mathmlEntryId }}</span>
    </span>
    <span class="row-actions">
      <button class="link" type="button" :data-testid="`batch-evidence-review-${row.id}`" @click="showModal = true">复查原实读内容</button>
      <RouterLink class="link" :to="{ path: '/mathml', query: { readerEntry: String(evidence.mathmlEntryId), manuscript: evidence.manuscript } }"
        :data-testid="`batch-evidence-open-reader-${row.id}`">打开读阅件</RouterLink>
    </span>
    <MathmlEvidenceModal v-model="showModal" :evidence="evidence" />
  </td>
  <td v-else class="batch-evidence-cell is-empty">—</td>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { EntryRow } from '@/data/types'
import { getBatchEvidence } from '@/domain/mathml-reader'
import MathmlEvidenceModal from '@/components/MathmlEvidenceModal.vue'

const props = defineProps<{ row: EntryRow }>()
const showModal = ref(false)
const evidence = computed(() => getBatchEvidence(props.row))
</script>

<style scoped>
.batch-evidence-cell { min-width: 15em; }
.evidence-summary { display: flex; flex-direction: column; gap: 2px; font-size: 12px; }
.evidence-summary strong { color: #175849; font-size: 13px; }
.evidence-version { color: #1f6feb; font-family: 'IBM Plex Mono', monospace; }
.evidence-entry { color: var(--muted); }
.batch-evidence-cell.is-empty { color: var(--muted); text-align: center; }
</style>
