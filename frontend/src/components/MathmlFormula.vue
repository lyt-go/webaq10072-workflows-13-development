<template>
  <div
    ref="hostRef"
    class="mathml-render"
    :class="{ compact }"
    data-testid="mathml-formula"
    :data-numbers="numbers.join(' ')"
    aria-label="MathML 公式渲染"
  ></div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { extractMathNumbers, renderMathmlInto } from '@/domain/mathml-sanitize'

const props = withDefaults(defineProps<{
  fragment: string
  compact?: boolean
}>(), { compact: false })

const hostRef = ref<HTMLDivElement | null>(null)
const numbers = ref<string[]>([])

function paint() {
  const host = hostRef.value
  if (!host) return
  numbers.value = extractMathNumbers(props.fragment)
  const count = renderMathmlInto(host, props.fragment)
  host.dataset.mathCount = String(count)
  host.dataset.numbers = numbers.value.join(' ')
}

onMounted(paint)
watch(() => props.fragment, paint)
</script>
