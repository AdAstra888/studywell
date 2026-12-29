<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { ECharts, EChartsCoreOption } from 'echarts/core'

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer,
])

const props = withDefaults(
  defineProps<{
    option: EChartsCoreOption
    height?: string
    empty?: boolean
    emptyText?: string
  }>(),
  {
    height: '280px',
    empty: false,
    emptyText: '当前暂无可展示的数据',
  }
)

const chartEl = ref<HTMLDivElement | null>(null)
let chartInstance: ECharts | null = null
let resizeObserver: ResizeObserver | null = null

type ChartHostEl = HTMLDivElement & { __getEChartOption?: () => unknown }

const renderChart = () => {
  if (!chartEl.value || props.empty) return
  if (!chartInstance) {
    chartInstance = echarts.init(chartEl.value)
  }
  chartInstance.setOption(props.option, { notMerge: true })
  ;(chartEl.value as ChartHostEl).__getEChartOption = () => chartInstance?.getOption() ?? null
}

const disposeChart = () => {
  if (chartEl.value) {
    delete (chartEl.value as ChartHostEl).__getEChartOption
  }
  if (chartInstance) {
    chartInstance.dispose()
    chartInstance = null
  }
}

onMounted(() => {
  renderChart()
  if (chartEl.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      chartInstance?.resize()
    })
    resizeObserver.observe(chartEl.value)
  }
})

watch(
  () => [props.option, props.empty] as const,
  ([, isEmpty]) => {
    if (isEmpty) {
      disposeChart()
    } else {
      window.requestAnimationFrame(() => {
        renderChart()
        chartInstance?.resize()
      })
    }
  },
  { deep: true }
)

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  disposeChart()
})
</script>

<template>
  <div class="relative w-full" :style="{ height }">
    <div
      v-if="empty"
      data-testid="chart-empty-state"
      class="flex h-full w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center"
    >
      <slot name="empty">
        <p class="text-sm font-medium text-slate-600">{{ emptyText }}</p>
        <p class="mt-1 text-xs text-slate-400">完成微运动或手动补录记录后，图表将立即自动更新</p>
      </slot>
    </div>
    <div v-show="!empty" ref="chartEl" data-testid="echart-host" class="h-full w-full"></div>
  </div>
</template>
