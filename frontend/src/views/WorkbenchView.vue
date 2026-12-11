<template>
  <section class="page" :data-module="meta.key">
    <header class="page-head">
      <div>
        <h2>{{ meta.name }}</h2>
        <p class="page-desc">{{ meta.desc }}</p>
      </div>
      <div class="page-actions">
        <button class="btn primary" data-testid="open-create" type="button" @click="openCreate">登记{{ meta.entity }}</button>
        <button class="btn" data-testid="export" type="button" @click="exportRows">导出{{ meta.name }}清单</button>
        <button class="btn" type="button" @click="batchConfirm">批量提交确认</button>
        <button class="btn" type="button" @click="resetCurrentModule">重置本模块</button>
      </div>
    </header>

    <div class="stat-row">
      <article v-for="item in stats" :key="item.label" class="stat-card">
        <span class="stat-label">{{ item.label }}</span>
        <strong class="stat-value">{{ item.value }}</strong>
      </article>
    </div>

    <p class="status-legend">
      <span v-for="item in statusSummary" :key="item.status" class="legend-item">{{ item.status }}：{{ item.count }}</span>
    </p>

    <form class="filter-bar" @submit.prevent="reload">
      <label v-for="field in filterFields" :key="field" class="filter-item">
        <span>{{ field }}</span>
        <input v-model="filters[field]" :data-testid="`filter-${field}`" :placeholder="`按${field}检索`" />
      </label>
      <button class="btn" data-testid="query" type="submit">查询</button>
      <button class="btn ghost" data-testid="reset" type="button" @click="resetFilters">重置条件</button>
    </form>

    <MathmlReaderPanel v-if="meta.key === 'mathml'" />

    <div class="table-scroll"><table class="data-table">
      <thead>
        <tr>
          <th v-for="column in meta.fields" :key="column">{{ column }}</th>
          <th v-if="meta.key === 'batch'">MathML实读版本</th>
          <th>当前状态</th>
          <th>可执行动作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="String(row.id)" :data-testid="`row-${row.id}`" :data-status="String(row.status)">
          <td v-for="column in meta.fields" :key="column">{{ row[column] ?? '—' }}</td>
          <BatchEvidenceCell v-if="meta.key === 'batch'" :row="row" />
          <td>{{ row.status }}</td>
          <td class="row-actions">
            <button v-for="action in meta.actions" :key="action" class="link" type="button"
              :data-testid="`action-${row.id}-${action}`" @click="runAction(action, row)">{{ action }}</button>
          </td>
        </tr>
        <tr v-if="!rows.length">
          <td :colspan="tableColspan" class="empty-state">暂无{{ meta.name }}数据，可先登记{{ meta.entity }}</td>
        </tr>
      </tbody>
    </table></div>

    <BatchEvidencePanel v-if="meta.key === 'batch'" :tick="evidenceTick" />

    <div v-if="showCreate" class="modal-backdrop" data-testid="create-modal">
      <form class="modal" @submit.prevent="submitCreate">
        <h3>登记{{ meta.entity }}</h3>
        <label v-for="field in meta.fields" :key="field" class="create-field">
          <span>{{ field }}</span>
          <input v-model="createValues[field]" :data-testid="`create-${field}`"
            :required="meta.fields.slice(0, 3).includes(field)" />
        </label>
        <div class="page-actions">
          <button class="btn" type="button" @click="showCreate = false">取消</button>
          <button class="btn primary" data-testid="submit-create" type="submit" :disabled="creating">
            {{ creating ? '提交中…' : '确认登记' }}
          </button>
        </div>
      </form>
    </div>

    <footer class="page-foot">
      <span>共 {{ total }} 条{{ meta.name }}记录</span>
      <span v-if="noticeMessage" class="notice-text" data-testid="workbench-notice">{{ noticeMessage }}</span>
      <span v-if="errorMessage" class="error-text">{{ errorMessage }}</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { createEntry, downloadEntries, listEntries, moduleMeta, runAction as applyAction, batchRunAction, resetModule } from '@/api/local-service'
import type { EntryRow } from '@/data/types'
import MathmlReaderPanel from '@/components/MathmlReaderPanel.vue'
import BatchEvidencePanel from '@/components/BatchEvidencePanel.vue'
import BatchEvidenceCell from '@/components/BatchEvidenceCell.vue'
import { linkLatestReceiptToBatch } from '@/domain/mathml-reader'

const props = defineProps<{ moduleKey: string }>()
const meta = moduleMeta(props.moduleKey)
const rows = ref<EntryRow[]>([])
const total = ref(0)
const errorMessage = ref('')
const noticeMessage = ref('')
const filters = ref<Record<string, string>>({})
const filterFields = meta.fields.slice(0, 3)
const showCreate = ref(false)
const creating = ref(false)
const createValues = ref<Record<string, string>>({})
// 列表每次重新加载后递增，用于通知 batch 模块的实读凭证台账刷新。
const evidenceTick = ref(0)

const tableColspan = computed(() => meta.fields.length + 2 + (meta.key === 'batch' ? 1 : 0))

const stats = computed(() => [
  { label: meta.metrics[0], value: total.value },
  { label: meta.metrics[1], value: rows.value.filter((row) => row.status === meta.statuses[1]).length },
  { label: meta.metrics[2], value: rows.value.filter((row) => row.status === (meta.statuses.includes('已确认') ? '已确认' : meta.statuses[meta.statuses.length - 1])).length },
])

const statusSummary = computed(() =>
  meta.statuses.map((status) => ({ status, count: rows.value.filter((row) => String(row.status) === status).length })),
)

function resetFilters() { filters.value = {}; void reload() }

async function exportRows() {
  errorMessage.value = ''
  try { await downloadEntries(meta.key, filters.value) } catch (error) { errorMessage.value = error instanceof Error ? error.message : '导出失败' }
}

function openCreate() { createValues.value = Object.fromEntries(meta.fields.map((field) => [field, ''])); errorMessage.value = ''; noticeMessage.value = ''; showCreate.value = true }

async function submitCreate() {
  creating.value = true; errorMessage.value = ''; noticeMessage.value = ''
  try {
    const result = await createEntry(meta.key, createValues.value)
    if (!result.ok) throw new Error(result.message)
    // 批量审核（MathML审查）登记时，自动挂钩接班人最近一次按同稿件实读的版本凭证。
    if (meta.key === 'batch' && result.id !== undefined) {
      try {
        const evidence = linkLatestReceiptToBatch(result.id, createValues.value['稿件标识'])
        if (evidence) noticeMessage.value = `已关联本次 MathML 实读凭证：数字 ${evidence.numbers.join('、') || '—'}，版本 ${evidence.versionLabel}`
      } catch { /* 凭证关联是增强链路，不阻断登记本身 */ }
    }
    showCreate.value = false; await reload()
  }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '登记失败' }
  finally { creating.value = false }
}

async function runAction(action: string, row: EntryRow) {
  errorMessage.value = ''
  try { const result = await applyAction(meta.key, Number(row.id), action); if (!result.ok) throw new Error(result.message); await reload() }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '操作失败' }
}

async function batchConfirm() {
  errorMessage.value = ''
  try { const result = await batchRunAction(meta.key, '提交确认'); errorMessage.value = result.message; await reload() }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '批量确认失败' }
}

async function resetCurrentModule() {
  if (confirm(`确定要重置${meta.name}模块为初始示例数据吗？`)) { resetModule(meta.key); await reload() }
}

let requestNumber = 0
async function reload() {
  const current = ++requestNumber; errorMessage.value = ''
  try { const payload = await listEntries(meta.key, filters.value); if (current !== requestNumber) return; rows.value = payload.items; total.value = payload.total; evidenceTick.value += 1 }
  catch (error) { if (current === requestNumber) errorMessage.value = error instanceof Error ? error.message : '业务列表读取失败' }
}

onMounted(reload)
</script>