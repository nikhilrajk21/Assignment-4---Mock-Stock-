import CandleChart from './candle-chart.mjs'
import { createApp, h, ref } from 'vue'
import './backtest.css'

createApp({
  setup() {
    const status = ref('Ready to check the backend.')

    async function checkHealth() {
      status.value = 'Checking backend...'
      try {
        const response = await fetch('/api/health')
        if (!response.ok) throw new Error('Health request failed')
        const result = await response.json()
        status.value = 'Backend status: ' + result.status
      } catch {
        status.value = 'Backend unavailable.'
      }
    }

    return () => h('main', { class: 'workstation' }, [
      h(CandleChart),
      h('footer', { class: 'workstation-footer' }, [
        h('button', { type: 'button', onClick: checkHealth }, 'Check backend status'),
        h('p', { role: 'status' }, status.value),
      ]),
    ])
  },
}).mount('#app')
