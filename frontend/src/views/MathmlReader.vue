<template>
  <section class="page" data-module="mathml-reader">
    <header class="page-head">
      <div>
        <h2>MathML 读阅件</h2>
        <p class="page-desc">按稿件查询已批准的数学说明，打开可核对稿件与公式版本的完整读阅件。</p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" to="/mathml">返回 MathML 审查清单</RouterLink>
        <RouterLink class="btn primary" to="/batch">进入批量审核</RouterLink>
      </div>
    </header>
    <MathmlReaderPanel standalone />
  </section>
</template>

<script setup lang="ts">
import MathmlReaderPanel from '@/components/MathmlReaderPanel.vue'
</script>
