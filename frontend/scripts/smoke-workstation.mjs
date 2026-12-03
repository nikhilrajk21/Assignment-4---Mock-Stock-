import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const runner = fileURLToPath(new URL('./smoke-live.mjs', import.meta.url))
const env = { ...process.env }
env.OPENAI_API_KEY = ''
delete env.IST402_VOLUME_RECORDING
for (const scenario of ['--volume-reference', '--sma', '--pnl', '--backtest', '--chart-decision', '--chart-chat', '--automation', '--voice']) {
  console.log('Workstation smoke test ' + scenario)
  const run = spawnSync(process.execPath, [runner, scenario], { env, stdio: 'inherit' })
  if (run.error) throw run.error
  if (run.status !== 0) process.exit(run.status ?? 1)
}
console.log('PASS: workstation smoke test')
