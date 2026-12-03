import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer as createSocket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { createServer as createVite } from 'vite'
import { recordDemo } from './capture-demo.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const directory = await mkdtemp(join(tmpdir(), 'ist402-live-'))
const reservation = createSocket().listen(0, '127.0.0.1')
await once(reservation, 'listening')
const port = reservation.address().port
await new Promise(resolve => reservation.close(resolve))
const api = 'http://127.0.0.1:' + port
const python = process.env.IST402_PYTHON ?? 'python'
const liveWorkflow = process.argv.includes('--live-workflow')
const live = liveWorkflow || process.argv.includes('--live')
const pnl = process.argv.includes('--pnl')
if (pnl) {
  execFileSync(python, ['-B', '-m', 'scripts.pnl_fixture', join(directory, 'observations.sqlite3')], { cwd: root })
}
const indicators = process.argv.includes('--indicators')
if (indicators) {
  await writeFile(join(directory, 'indicator-fixture.csv'), [
    'timestamp,open,high,low,close,volume',
    '2026-11-09T14:30:00Z,10,12,9,11,100',
    '2026-11-09T14:31:00Z,11,15,10,14,110',
    '2026-11-09T14:32:00Z,12,13,11,12,120',
  ].join('\n'))
}
const history = process.argv.includes('--history')
const voice = process.argv.includes('--voice')
const speechFile = process.env.IST402_VOICE_TEST_WAV
const chartDecision = history || voice || process.argv.includes('--chart-decision')
const demo = process.argv.includes('--part-4-2-demo')
const chat = process.argv.includes('--chart-chat')
const liveChat = process.argv.includes('--chart-chat-live')
function assertEmptyChatLedger() {
  const query = 'import json,sqlite3,sys; db=sqlite3.connect(sys.argv[1]); print(json.dumps([db.execute("select count(*) from paper_orders").fetchone()[0],db.execute("select count(*) from paper_fills").fetchone()[0]])); db.close()'
  const counts = JSON.parse(execFileSync(python, ['-B', '-c', query, join(directory, 'observations.sqlite3')], { encoding: 'utf8' }))
  assert.deepEqual(counts, [0, 0], 'Chart chat must leave the disposable paper ledger empty')
}
const sma = chartDecision || demo || process.argv.includes('--sma')
const automation = process.argv.includes('--automation')
const paper = process.argv.includes('--paper')
const volumeReference = process.argv.includes('--volume-reference')
const volumeRecording = volumeReference && process.env.IST402_VOLUME_RECORDING
const replay = automation || paper || sma || volumeReference || process.argv.includes('--replay')
if (replay) {
  execFileSync(python, ['-B', '-c', `
from datetime import datetime
from pathlib import Path
import sys
import json, os, sqlite3
from backend.observations import ObservationStore
store = ObservationStore(Path(sys.argv[1]))
fixture = [
    ("14:59:59", "14:59:59", 99, 1000),
    ("15:00:05", "15:00:05", 100, 1004),
    ("15:00:50", "15:00:50", 101, 1011),
    ("15:00:20", "15:01:03", 103, 1009),
]
if sys.argv[2] == "sma":
    fixture = [(f"15:{minute:02d}:00", f"15:{minute + 1:02d}:00", price, 1000 + minute)
               for minute, price in enumerate((13, 10, 7, 13, 19, 7, 1))]
    fixture.append(("15:07:05", "15:07:05", 100, 1008))
if sys.argv[2] == "paper":
    fixture = [(f"15:{minute:02d}:05", f"15:{minute:02d}:05", price, 1000 + minute)
               for minute, price in enumerate((99, 100, 110, 105))]
if sys.argv[2] == "automation":
    fixture = [
        ("15:00:00", "15:01:00", 13, 1000),
        ("15:01:00", "15:02:00", 10, 1001),
        ("15:02:00", "15:03:00", 7, 1002),
        ("15:03:00", "15:04:00", 13, 1003),
        ("15:04:00", "15:05:00", 19, 1004),
        ("15:05:05", "15:05:05", 100, 1005),
        ("15:05:50", "15:06:00", 7, 1006),
        ("15:06:00", "15:07:00", 1, 1007),
        ("15:07:05", "15:07:05", 110, 1008),
        ("15:07:50", "15:08:00", 5, 1009),
        ("15:08:05", "15:08:05", 105, 1010),
        ("15:08:50", "15:09:00", 9, 1011),
        ("15:09:50", "15:10:00", 6, 1012),
    ]
if sys.argv[2] == "volume-reference" and os.environ.get("IST402_VOLUME_RECORDING"):
    fixture = []
    source = Path(os.environ["IST402_VOLUME_RECORDING"]).resolve()
    with sqlite3.connect(source.as_uri() + "?mode=ro", uri=True) as db:
        for receipt, raw in db.execute("""SELECT received_at_utc, source_json FROM observations
            WHERE symbol='AAPL' AND received_at_utc >= '2026-11-13T16:19' AND received_at_utc < '2026-11-13T16:22'
            ORDER BY id"""):
            store.record(json.loads(raw), datetime.fromisoformat(receipt))
for source, receipt, price, total in fixture:
    stamp = datetime.fromisoformat("2026-11-09T" + source + "+00:00")
    received = datetime.fromisoformat("2026-11-09T" + receipt + "+00:00")
    store.record({"id": "AAPL", "time": int(stamp.timestamp() * 1000),
                  "price": price, "day_volume": total}, received)
`, join(directory, 'observations.sqlite3'), volumeReference ? 'volume-reference'
  : automation ? 'automation' : paper ? 'paper' : sma ? 'sma' : 'replay'], { cwd: root })
}
const syntheticOnly = chat || liveChat || process.argv.includes('--classroom-assessment')
const args = (chartDecision || automation || chat) && !live
  ? ['-B', '-m', 'scripts.chart_decision_test_app', String(port), directory, chat ? 'chat' : automation ? 'automation' : history ? 'history' : 'chart']
  : indicators
  ? ['-B', '-c',
    'from pathlib import Path; import sys, uvicorn; import backend.main as app; app.CANDLE_FILE = Path(sys.argv[1]); uvicorn.run(app.app, host="127.0.0.1", port=int(sys.argv[2]))',
    join(directory, 'indicator-fixture.csv'), String(port)]
  : live || replay || pnl || syntheticOnly
  ? ['-B', '-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', String(port)]
  : ['-B', '-m', 'scripts.live_test_feed', String(port), directory]
const spawnBackend = () => spawn(python, args, {
  env: { ...process.env, IST402_YAHOO_LIVE: replay || indicators || pnl || syntheticOnly ? '0' : '1',
    IST402_TEST_MARKET_DATA: live ? '0' : '1', IST402_TEST_SINGLE_SUBSCRIPTION: live ? '1' : '0',
    IST402_OBSERVATIONS_DB: join(directory, 'observations.sqlite3') },
  cwd: root, stdio: 'inherit', windowsHide: true,
})
let backend = spawnBackend()
let exited = once(backend, 'exit')
let vite, browser, page
async function waitForBackend() {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline && backend.exitCode === null && backend.signalCode === null) {
    try {
      if ((await fetch(api + '/api/health', { signal: AbortSignal.timeout(1000) })).ok) return
    } catch {}
    await delay(250)
  }
  throw new Error(`FastAPI did not become ready at ${api} (exit ${backend.exitCode}, signal ${backend.signalCode})`)
}

try {
  await waitForBackend()

  vite = await createVite({
    configFile: false,
    root: join(root, 'frontend'),
    server: { port: 0, watch: null, proxy: { '/api': { target: api, ws: true } } },
  })
  await vite.listen()
  browser = await chromium.launch({
    channel: process.env.IST402_BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : undefined),
    args: voice ? [
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
      ...(speechFile ? ['--use-file-for-fake-audio-capture=' + speechFile + '%noloop'] : []),
    ] : [],
  })
  const context = await browser.newContext({ permissions: voice ? ['microphone'] : [] })
  page = await context.newPage()
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', error => { errors.push(error); console.error(error) })
  await page.goto(vite.resolvedUrls.local[0])
  if (liveChat) {
    await page.getByText('AAPL · Synthetic one-minute sample', { exact: true }).waitFor()
    const panel = page.getByRole('region', { name: 'Chart chat' })
    const inspect = page.getByLabel('Inspect candle')
    const messages = panel.getByRole('list', { name: 'Chat messages' }).locator(':scope > li')
    const send = async (value, count) => {
      await panel.getByRole('textbox', { name: 'Message' }).fill(value)
      const [response] = await Promise.all([
        page.waitForResponse(res => new URL(res.url()).pathname === '/api/chart-chat', { timeout: 80000 }),
        panel.getByRole('button', { name: 'Send', exact: true }).click(),
      ])
      if (!response.ok()) assert.fail(`Chart chat returned HTTP ${response.status()}: ${await response.text()}`)
      await messages.nth(count - 1).waitFor({ timeout: 80000 })
      return messages.nth(count - 1)
    }
    const assess = async (turn, clock) => {
      await turn.getByText('Chart assessment used', { exact: true }).click()
      const pattern = new RegExp(`${clock}:00Z.*(LONG|SHORT|WAIT) · Choice probability`)
      const result = turn.getByText(pattern)
      await result.waitFor()
      return (await result.innerText()).match(pattern)[1]
    }
    await inspect.selectOption({ label: '2026-11-09 14:31:00 UTC' })
    const rules = await send('What does WAIT mean under the chart assessment rules?', 1)
    await rules.getByText('Rules used', { exact: true }).waitFor()
    assert.equal(await rules.getByText('Chart assessment used', { exact: true }).count(), 0)
    const earlier = await assess(await send('Assess the currently attached chart and report its chart time.', 2), '14:31')
    await inspect.selectOption({ label: '2026-11-09 14:32:00 UTC' })
    const compare = await send('Assess the currently attached chart and compare it with your earlier assessment. Put each UTC chart time and its exact choice together on its own line.', 3)
    const current = await assess(compare, '14:32')
    const reply = await compare.locator(':scope > p').nth(1).textContent()
    assert.match(reply, new RegExp(`14:31[^\\n]*\\b${earlier}\\b`, 'i'))
    assert.match(reply, new RegExp(`14:32[^\\n]*\\b${current}\\b`, 'i'))
    assert.equal(await page.getByRole('table', { name: 'Paper order history' }).count(), 0)
    assertEmptyChatLedger()
    assert.deepEqual(errors, [])
    console.log('PASS: live SDK rules and assessments, both chart times and choices match, no stored order or fill')
  } else if (chat) {
    await page.getByText('AAPL · Synthetic one-minute sample', { exact: true }).waitFor()
    const panel = page.getByRole('region', { name: 'Chart chat' })
    const send = async text => {
      await panel.getByRole('textbox', { name: 'Message' }).fill(text)
      await panel.getByRole('button', { name: 'Send', exact: true }).click()
    }
    const inspect = page.getByLabel('Inspect candle')
    await inspect.selectOption({ label: '2026-11-09 14:31:00 UTC' })
    await send('What does WAIT mean?')
    await panel.getByText('Rules used', { exact: true }).waitFor()
    assert.equal(await panel.getByText('Chart assessment used', { exact: true }).count(), 0)
    await send('Assess the chart')
    await inspect.selectOption({ label: '2026-11-09 14:32:00 UTC' })
    await panel.getByText('Assessment at 2026-11-09T14:31:00Z').waitFor()
    await send('Assess the updated chart')
    await panel.getByText('Assessment at 2026-11-09T14:32:00Z').waitFor()
    await panel.getByText('Chart assessment used', { exact: true }).last().click()
    await panel.getByText(/WAIT · Choice probability 0\.0%/).last().waitFor()
    await send('Compare the two assessments')
    await panel.getByText('Compared chart times 2026-11-09T14:31:00Z and 2026-11-09T14:32:00Z').waitFor()
    await send('Simulate worker failure')
    await panel.getByText('Controlled chat worker failure.').waitFor()
    await panel.getByRole('button', { name: 'New chat' }).click()
    await send('Compare the two assessments')
    await panel.getByText('No prior assessment.').waitFor()
    assert.equal(await page.getByRole('table', { name: 'Paper order history' }).count(), 0)
    assertEmptyChatLedger()
    assert.equal(errors.length, 0)
    console.log('PASS: browser chart chat rules, frozen times, comparisons, fresh chat, and worker failure with stub worker')
  } else if (demo) {
    const destination = process.env.IST402_DEMO_FILE
    if (!destination) throw new Error('Set IST402_DEMO_FILE to the output .webm path')
    await recordDemo(page, destination, async caption => {
      await page.getByRole('button', { name: 'Replay recorded session' }).click()
      await page.getByLabel('Recorded session').locator('option').first().waitFor({ state: 'attached' })
      await page.getByRole('button', { name: 'Start replay' }).press('Enter')
      await page.getByText('Observation 1 of 8', { exact: false }).waitFor()
      caption('Replay fixture · Seven minute closes and a final forming minute')
      for (let step = 2; step <= 5; step++) {
        await page.getByRole('button', { name: 'Next observation' }).press('Enter')
        await page.getByText(`Observation ${step} of 8`, { exact: false }).waitFor()
      }
      const marker = page.getByRole('list', { name: 'Crossover markers' }).getByText(/Upward crossover/)
      await marker.scrollIntoViewIfNeeded()
      caption('Confirmed upward crossover · Short SMA 16.00 · Long SMA 13.00')
      await delay(4500)
      await page.getByRole('button', { name: 'Apply SMA crossover' }).click()
      const orders = page.getByRole('table', { name: 'Paper order history' })
      await orders.getByText('pending', { exact: true }).scrollIntoViewIfNeeded()
      caption('A fresh account queues one simulated order for the next observation')
      await delay(4500)
      await page.getByRole('button', { name: 'Next observation' }).press('Enter')
      await orders.getByText('$7.00', { exact: true }).scrollIntoViewIfNeeded()
      caption('Next replay observation · One simulated share fills at $7.00')
      await delay(5000)
      const upload = process.env.IST402_DEMO_CSV
      if (upload) {
        await page.getByLabel('Historical minute CSV (optional)').setInputFiles(upload)
        await page.getByLabel('Starting cash (USD)').fill('1000')
      }
      await page.getByRole('button', { name: 'Run backtest' }).click()
      const summary = page.getByText(/Starting cash .*Ending equity .*Return/)
      await summary.scrollIntoViewIfNeeded()
      caption(upload ? 'Recorded AAPL backtest · Simulated fills at the next available open'
        : 'Synthetic backtest · Simulated fills at the next available open')
      await delay(6500)
      await page.getByRole('table', { name: 'Simulated orders' }).scrollIntoViewIfNeeded()
      caption('Review both signals and fills · The backtest uses its own account')
      await delay(4500)
      await page.getByRole('table', { name: 'Account after each candle' }).scrollIntoViewIfNeeded()
      caption('Inspect cash, positions, profit and loss, and total equity')
    })
    console.log('Recorded Part 4.2 demonstration')
  } else if (volumeReference) {
    const timestamp = volumeRecording ? '2026-11-13 16:20:00' : '2026-11-09 15:00:00'
    const retrievedAt = '2026-11-09T16:00:00Z'
    if (!volumeRecording) {
      await page.route('**/api/volume-reference?*', route =>
        route.fulfill({ json: { volume: 17, retrieved_at: retrievedAt } }))
    }
    await page.getByRole('button', { name: 'Replay recorded session' }).click()
    await page.getByLabel('Recorded session').locator('option').first().waitFor({ state: 'attached' })
    await page.getByRole('button', { name: 'Start replay' }).press('Enter')
    const frame = page.getByText(/Observation 1 of /)
    await frame.waitFor()
    const total = Number((await frame.innerText()).match(/Observation 1 of (\d+)/)[1])
    for (let step = 2; step <= total; step++) {
      await page.getByRole('button', { name: 'Next observation' }).press('Enter')
      await page.getByText(new RegExp(`Observation ${step} of ${total}\\b`)).waitFor()
    }
    await page.getByLabel('Inspect candle').selectOption({ label: timestamp + ' UTC' })
    const estimate = page.getByText('Volume', { exact: true }).locator('..').locator('dd')
    const original = await estimate.innerText()
    if (!volumeRecording) assert.equal(original, '11 shares')
    const comparison = page.waitForRequest(request => new URL(request.url()).pathname === '/api/volume-reference')
    await page.getByRole('button', { name: 'Compare with Yahoo historical volume' }).click()
    const requestUrl = new URL((await comparison).url())
    assert.equal(Date.parse(requestUrl.searchParams.get('timestamp')), Date.parse(timestamp.replace(' ', 'T') + 'Z'))
    const history = page.getByText(/Yahoo historical volume: [0-9,]+ shares · Retrieved/)
    await history.waitFor({ timeout: 30000 })
    if (!volumeRecording) assert.equal(await history.innerText(), `Yahoo historical volume: 17 shares · Retrieved ${retrievedAt}`)
    assert.equal(await estimate.innerText(), original)
    console.log('PASS: recorded volume retained:', original, '·', await history.innerText())
  } else if (process.argv.includes('--classroom-assessment')) {
    await page.getByText('AAPL · Synthetic one-minute sample', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Assess two completed candles' }).click()
    const assessment = page.getByLabel('Classroom chart assessment')
    await assessment.getByText(/^(LONG|SHORT|WAIT) · Choice probability/).waitFor({ timeout: 40000 })
    await assessment.getByText(/AAPL · Chart time .* · Synthetic sample/).waitFor()
    assert.equal(await page.getByRole('table', { name: 'Paper order history' }).count(), 0)
    console.log('PASS: live Decisions API on a synthetic chart:', await assessment.innerText())
  } else if (process.argv.includes('--backtest')) {
    const recorded = process.env.IST402_BACKTEST_ACCEPTANCE_CSV
    if (recorded) {
      await page.getByLabel('Historical minute CSV (optional)').setInputFiles(recorded)
      await page.getByLabel('Starting cash (USD)').fill('1000')
    }
    await page.getByRole('button', { name: 'Run backtest', exact: true }).click()
    const orders = page.getByRole('table', { name: 'Simulated orders' })
    if (recorded) {
      await page.getByText(/Ending equity \$1,002\.34.*Return 0\.23%/).waitFor()
      assert.equal(await orders.getByRole('cell', { name: 'filled', exact: true }).count(), 15)
      assert.equal(await page.getByRole('table', { name: 'Account after each candle' }).locator('tbody tr').count(), 42)
    } else {
      await page.getByText(/Ending equity \$96\.00/).waitFor()
      await orders.getByRole('row').filter({ hasText: /buy.*filled.*\$10\.00/ }).waitFor()
      await orders.getByRole('row').filter({ hasText: /sell.*filled.*\$8\.00/ }).waitFor()
    }
    assert.equal(errors.length, 0)
    console.log(recorded ? 'PASS: uploaded AAPL recording, 42 valuations, 15 fills, and $1,002.34 ending equity'
      : 'PASS: browser backtest, both simulated fills and ending equity')
  } else if (automation) {
    const press = name => page.getByRole('button', { name, exact: true }).press('Enter')
    await press('Replay recorded session')
    await page.getByLabel('Recorded session').locator('option').first().waitFor({ state: 'attached' })
    await press('Start replay')
    await page.getByText(/Observation 1 of 13/).waitFor()
    async function step(number) {
      await page.getByRole('button', { name: 'Next observation', exact: true }).click()
      await page.getByText(new RegExp('Observation ' + number + ' of 13')).waitFor()
    }
    for (const number of [2, 3, 4]) await step(number)
    await page.getByLabel('Automation buy shares').fill('4')
    await page.getByLabel('Automation sell shares').fill('1')
    await press('Start paper automation')
    await page.getByText('Paper automation is running.').waitFor()
    const orderHistory = page.getByRole('table', { name: 'Paper order history' })
    const automationHistory = page.getByRole('table', { name: 'Paper automation history' })
    const pending = () => orderHistory.getByText('pending', { exact: true }).waitFor()
    const account = async (cash, shares) => {
      await page.waitForFunction(([cash, shares]) => {
        const rows = document.querySelectorAll('[aria-label="Paper balances"] dd')
        return rows[0]?.textContent === cash && rows[1]?.textContent === shares
      }, [cash, shares])
    }
    await account('$1,000.00', '0')
    const firstRequest = page.waitForRequest(request => request.method() === 'POST'
      && request.url().endsWith('/api/paper/automation/analyze'))
    let releaseAnalysis
    const gate = new Promise(resolve => { releaseAnalysis = resolve })
    await page.route('**/api/paper/automation/analyze', async route => {
      await gate
      await route.continue()
    }, { times: 1 })
    await step(5)
    const approved = (await firstRequest).postDataJSON()
    const held = await page.getByRole('button', { name: 'Next observation', exact: true }).isDisabled()
    releaseAnalysis()
    assert.ok(held, 'Replay must wait for the automatic decision before exposing the next fill price')
    await pending()
    await step(6)
    await account('$600.00', '4')
    const duplicate = await page.request.post(vite.resolvedUrls.local[0] + 'api/paper/automation/analyze',
      { data: approved })
    assert.equal(duplicate.ok(), true)
    await account('$600.00', '4')
    await step(7)
    await step(8)
    await pending()
    await step(9)
    await account('$710.00', '3')
    await step(10)
    await pending()
    await step(11)
    await account('$1,025.00', '0')
    await step(12)
    await automationHistory.getByText('unsupported_signal', { exact: true }).waitFor()
    await account('$1,025.00', '0')
    const apiUrl = vite.resolvedUrls.local[0] + 'api/paper/automation'
    const beforeStop = await (await page.request.get(apiUrl)).json()
    await press('Stop paper automation')
    await page.getByText('Paper automation is stopped.').waitFor()
    await step(13)
    const stopped = await (await page.request.get(apiUrl)).json()
    assert.equal(stopped.enabled, false)
    assert.equal(stopped.attempts.length, beforeStop.attempts.length)
    const result = JSON.parse(execFileSync(python, ['-B', '-c', `
import json, sqlite3, sys
with sqlite3.connect(sys.argv[1]) as db:
    fills = db.execute("SELECT CAST(price AS REAL), quantity FROM paper_fills ORDER BY order_id").fetchall()
    pnl = db.execute("SELECT CAST(realized AS REAL), CAST(unrealized AS REAL) FROM paper_pnl ORDER BY id DESC LIMIT 1").fetchone()
    print(json.dumps([fills,pnl]))
`, join(directory, 'observations.sqlite3')], { encoding: 'utf8' }))
    assert.deepEqual(result, [[[100, 4], [110, 1], [105, 3]], [25, 0]])
    const ledger = () => execFileSync(python, ['-B', '-c', `
import json,sqlite3,sys
from pathlib import Path
with sqlite3.connect(Path(sys.argv[1]).as_uri() + "?mode=ro", uri=True) as db:
    tables = db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name GLOB 'paper_*' ORDER BY name")
    print(json.dumps({name: db.execute(f'SELECT * FROM "{name}" ORDER BY rowid').fetchall() for name, in tables}))
`, join(directory, 'observations.sqlite3')], { encoding: 'utf8' })
    const beforeChat = ledger()
    const panel = page.getByRole('region', { name: 'Chart chat' })
    await panel.getByLabel('Include selected one-minute chart').uncheck({ force: true })
    await press('Refresh decisions')
    const fill = stopped.attempts.find(row => row.fill_price === 100)
    const skip = stopped.attempts.find(row => row.review === 'unsupported_signal')
    for (const attempt of [fill, skip]) {
      await page.getByLabel('Saved decision', { exact: true }).selectOption(attempt.decision_id)
      await panel.getByText('Attached saved decision ' + attempt.decision_id).waitFor()
      await panel.getByRole('textbox', { name: 'Message' }).fill(
        'Use the selected saved decision. Give its ID and explain the checked outcome. If filled, give shares, fill price and cash after the fill. If skipped, explain why.')
      const [response] = await Promise.all([
        page.waitForResponse(res => new URL(res.url()).pathname === '/api/chart-chat', { timeout: 80000 }),
        panel.getByRole('button', { name: 'Send', exact: true }).click(),
      ])
      assert.equal(response.status(), 200, await response.text())
      const { message, calls } = await response.json()
      assert.ok(message.includes(attempt.decision_id))
      const saved = calls.find(call => call.tool === 'read_saved_decision')?.result
      assert.equal(saved?.decision_id, attempt.decision_id)
      assert.equal(saved.paper_outcome.automation_explanation, attempt.explanation)
      if (attempt === fill) {
        assert.match(message, /\b4\b/)
        assert.match(message, /\b100\b/)
        assert.match(message, /\b600\b/)
        assert.equal(Number(saved.paper_outcome.fill_price), 100)
        assert.equal(Number(saved.paper_outcome.cash_after_fill), 600)
        assert.equal(saved.paper_outcome.shares_after_fill, 4)
      } else {
        assert.match(message, /unsupported|veto|reject/i)
        assert.equal(saved.paper_outcome.order_id, null)
      }
      await panel.getByText('Saved decision used', { exact: true }).last().click()
      await panel.getByText(message, { exact: true }).last().waitFor()
    }
    assert.equal(ledger(), beforeChat, 'Chat must preserve every paper ledger row')
    console.log('PASS: selected saved fill and veto matched the chat replies and SQLite ledger stayed unchanged')
    const pnl = page.getByRole('table', { name: 'Profit and loss history' }).locator('tbody tr').last()
    await pnl.getByText('$1,025.00', { exact: true }).waitFor()
    assert.deepEqual((await pnl.locator('td').allTextContents()).slice(7), ['$25.00', '$0.00', '$25.00'])
    assert.deepEqual(errors, [])
    console.log('PASS: reviewed browser automation filled 100/110/105, deduped, vetoed, stopped, and matched SQLite')
  } else if (chartDecision) {
    await page.getByRole('button', { name: 'Replay recorded session' }).press('Enter')
    await page.getByLabel('Recorded session').locator('option').first().waitFor({ state: 'attached' })
    await page.getByRole('button', { name: 'Start replay' }).press('Enter')
    for (let step = 1; step <= 5; step++) {
      if (step > 1) await page.getByRole('button', { name: 'Next observation' }).press('Enter')
      await page.getByText(new RegExp('Observation ' + step + ' of 8')).waitFor()
    }
    await page.getByLabel('Inspect candle').selectOption({ label: '2026-11-09 15:04:00 UTC' })
    if (history) {
      for (const [index, choice] of ['long', 'short', 'wait'].entries()) {
        await page.getByRole('button', { name: 'Analyze chart direction' }).press('Enter')
        await page.getByText('Chart direction: ' + choice, { exact: true }).waitFor({ timeout: 30000 })
        const historical = await page.getByRole('img', { name: 'Historical five-minute price candles' }).getAttribute('src')
        const current = await page.getByRole('img', { name: 'Frozen price, volume, and indicator chart' }).getAttribute('src')
        const captured = JSON.parse(await readFile(join(directory, 'history-provider-' + index + '.json'), 'utf8'))
        assert.equal(captured.current, current)
        assert.equal(captured.history, historical)
        const digest = value => createHash('sha256').update(value).digest('hex')
        const compareSaved = 'import sqlite3,sys,hashlib,json; db=sqlite3.connect(sys.argv[1]); row=db.execute("select a.image_data, h.image_data, c.payload_json from chart_analyses a join chart_analysis_history_images h on h.analysis_id=a.id join chart_histories c on c.id=h.history_id order by a.rowid desc limit 1").fetchone(); print(json.dumps([hashlib.sha256(row[0].encode()).hexdigest(), hashlib.sha256(row[1].encode()).hexdigest(), json.loads(row[2])["source"]])); db.close()'
        const stored = JSON.parse(execFileSync(python, ['-B', '-c', compareSaved, join(directory, 'observations.sqlite3')], { encoding: 'utf8' }))
        assert.deepEqual(stored, [digest(current), digest(historical), 'Synthetic history fixture'])
        assert.equal(captured.context.coverage.change_percent, 12)
        assert.equal(captured.context.coverage.large_move, true)
        assert.equal('cash' in captured.context, false)
        assert.equal('candles' in captured.context, false)
        const coverage = await page.getByLabel('Evidence coverage').innerText()
        assert.match(coverage, /premarket/)
        assert.doesNotMatch(coverage, /\[object Object\]/)
      }
      const query = 'import sqlite3,sys,json; db=sqlite3.connect(sys.argv[1]); print(json.dumps([db.execute("select count(*) from "+t).fetchone()[0] for t in ["chart_analyses","chart_analysis_history_images","paper_orders","paper_fills"]])); db.close()'
      const counts = JSON.parse(execFileSync(python, ['-B', '-c', query, join(directory, 'observations.sqlite3')], { encoding: 'utf8' }))
      assert.deepEqual(counts, [3, 3, 0, 0])
      assert.deepEqual(errors, [])
      console.log('PASS: historical chart images, long/short/wait, coverage and SQLite without paper orders')
    } else {
    await page.getByRole('button', { name: 'Ask about chart' }).press('Enter')
    const preview = page.getByRole('img', { name: 'Frozen price, volume, and indicator chart' })
    await preview.waitFor()
    await page.getByText(/AAPL · 1m · Cutoff 2026-11-09T15:05:00Z/).waitFor()
    const decisionText = page.getByText(/^Decision [a-f0-9]+ · /)
    await decisionText.waitFor({ timeout: 20000 })
    const [, id] = (await decisionText.innerText()).split(' ')
    const response = await page.request.get(vite.resolvedUrls.local[0] + 'api/decisions/' + id)
    assert.equal(response.ok(), true)
    const decision = await response.json()
    const image = await preview.getAttribute('src')
    assert.equal(decision.image_data, image)
    assert.equal(decision.snapshot.timestamp, '2026-11-09T15:04:00Z')
    assert.equal(decision.snapshot.crossover, 'up')
    assert.equal(decision.snapshot.candles.at(-1).close, 19)
    const orderCount = execFileSync(python, ['-B', '-c',
      'import sqlite3,sys; db=sqlite3.connect(sys.argv[1]); print(db.execute("select count(*) from paper_orders").fetchone()[0]); db.close()',
      join(directory, 'observations.sqlite3')], { encoding: 'utf8' }).trim()
    assert.equal(orderCount, '0')
    if (!live) {
      const captured = JSON.parse(await readFile(join(directory, 'provider-record.json'), 'utf8'))
      assert.equal(captured.image_data, image)
      assert.equal(captured.snapshot.market_data_label, 'Synthetic replay fixture')
      const stored = execFileSync(python, ['-B', '-c',
        'import sqlite3,sys; db=sqlite3.connect(sys.argv[1]); print(db.execute("select image_data from decision_images where decision_id=?", (sys.argv[2],)).fetchone()[0]); db.close()',
        join(directory, 'observations.sqlite3'), id], { encoding: 'utf8' }).trim()
      assert.equal(stored, image)
      const decideUrl = vite.resolvedUrls.local[0] + 'api/decisions'
      const imageRequest = {
        snapshot_id: decision.snapshot_id, image_data: image,
        chart_start: decision.chart_start, chart_end: decision.chart_end,
      }
      for (const invalid of [
        { ...imageRequest, image_data: 'data:image/png;base64,ZmFrZQ==' },
        { ...imageRequest, chart_end: '2026-11-09T15:03:00Z' },
      ]) {
        const rejected = await page.request.post(decideUrl, { data: invalid })
        assert.equal(rejected.status(), 422)
      }
      assert.equal(captured.snapshot.id, decision.snapshot_id)
      assert.deepEqual(captured.questions, decision.questions)
      assert.deepEqual(decision.answers.map(answer => [answer.name, answer.choice]),
        [['action', 'buy'], ['crossover', 'up'], ['evidence', 'sufficient']])
      const displayed = page.locator('[aria-label="Chart questions and answers"] dd').allTextContents()
      assert.deepEqual(await displayed, ['buy', 'up', 'sufficient'])
      console.log('PASS: Edge captured a decodable frozen chart, saved matching answers, and left orders untouched')
    } else {
      console.log('LIVE chart:', decision.status, decision.explanation,
        decision.answers.map(answer => [answer.name, answer.choice]))
      if (!voice) assert.equal(decision.answers.length, 3, decision.explanation)
    }
    if (voice) {
      await page.getByLabel('Saved decision').selectOption(id)
      if (!live) {
        await page.evaluate(() => {
          const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
          navigator.mediaDevices.getUserMedia = async (...args) => {
            if (globalThis.ist402DenyMic) throw new DOMException('Denied', 'NotAllowedError')
            const media = await original(...args)
            globalThis.ist402VoiceTracks = media.getTracks()
            return media
          }
          globalThis.ist402DenyMic = true
        })
        await page.getByRole('button', { name: 'Start voice', exact: true }).press('Enter')
        await page.getByText('Microphone access was denied.').waitFor()
        await page.getByText('Microphone inactive', { exact: true }).waitFor()
        await page.evaluate(() => { globalThis.ist402DenyMic = false })
        await page.route('**/api/voice/sessions', async route => {
          const offer = route.request().postDataJSON()
          assert.equal(offer.decision_id, id)
          assert.match(offer.sdp, /m=audio/)
          await route.fulfill({ status: 502, json: { detail: 'Controlled voice exchange failure.' } })
        })
        await page.getByRole('button', { name: 'Start voice', exact: true }).press('Enter')
        await page.getByText('Controlled voice exchange failure.').waitFor({ timeout: 30000 })
        await page.getByText('Microphone inactive', { exact: true }).waitFor()
        assert.equal(await page.evaluate(() => globalThis.ist402VoiceTracks.every(track => track.readyState === 'ended')), true)
        console.log('PASS: Edge microphone denial and failed WebRTC exchange released the test audio track')
      } else {
        await page.getByRole('button', { name: 'Start voice', exact: true }).press('Enter')
        const status = await page.getByText(/OpenAI Live returned HTTP|Connected\. Ask about/).first()
        await status.waitFor({ timeout: 30000 })
        const detail = await status.innerText()
        console.log('LIVE voice session exchange:', detail)
        assert.match(detail, /Connected\. Ask about/, detail)
        if (speechFile) {
          const heard = page.getByLabel('What you said')
          const reply = page.getByLabel('Assistant reply')
          await heard.waitFor({ timeout: 30000 })
          await reply.waitFor({ timeout: 30000 })
          await page.waitForFunction(() =>
            /\b(buy|purchase)\b/i.test(document.querySelector('[aria-label="Assistant reply"]')?.textContent ?? ''))
          console.log('LIVE voice input:', await heard.innerText())
          console.log('LIVE voice reply:', await reply.innerText())
          await page.getByRole('button', { name: 'End voice', exact: true }).click()
          await page.getByText('Microphone inactive', { exact: true }).waitFor()
        }
      }
    }
    if (!live && !voice) {
      await writeFile(join(directory, 'provider-fail'), '')
      await page.getByRole('button', { name: 'Ask about chart' }).press('Enter')
      await page.getByText('Controlled provider failure.').waitFor()
      const unchanged = await (await page.request.get(vite.resolvedUrls.local[0] + 'api/paper')).json()
      assert.equal(unchanged.orders.length, 0)
      console.log('PASS: controlled provider failure surfaced without a paper order')
    }
    assert.deepEqual(errors, [])
    }
  } else if (pnl) {
    const ledger = [
      ['fill', 600, 4, 0, 0, 0],
      ['mark', 600, 4, 0, 40, 40],
      ['fill', 710, 3, 10, 30, 40],
      ['mark', 710, 3, 10, -15, -5],
      ['fill', 1025, 0, 25, 0, 25],
    ]
    const readLedger = () => JSON.parse(execFileSync(python, ['-B', '-c', `
import json, sqlite3, sys
db = sqlite3.connect(sys.argv[1])
rows = db.execute("""SELECT event_type, CAST(cash AS REAL), shares, CAST(realized AS REAL),
    CAST(unrealized AS REAL), CAST(total AS REAL) FROM paper_pnl ORDER BY id""").fetchall()
db.close()
print(json.dumps(rows))
`, join(directory, 'observations.sqlite3')], { encoding: 'utf8' }))
    const format = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
    const table = page.getByRole('table', { name: 'Profit and loss history' })
    async function compare() {
      assert.deepEqual(readLedger(), ledger)
      await table.locator('tbody tr').nth(4).waitFor()
      const rows = await table.locator('tbody tr').evaluateAll(nodes =>
        nodes.map(row => [...row.cells].map(cell => cell.innerText)))
      assert.deepEqual(rows.map(row => [row[0], ...row.slice(5)]), ledger.map(
        ([event, cash, shares, realized, unrealized, total]) =>
          [event, format.format(cash), String(shares), format.format(realized),
            format.format(unrealized), format.format(total)]))
      assert.deepEqual(rows.map(row => row[3]), ['$100.00', '$110.00', '$110.00', '$95.00', '$105.00'])
      assert.deepEqual(rows.map(row => row[4]), [
        'Paper fill', 'Completed candle close', 'Paper fill', 'Completed candle close', 'Paper fill',
      ])
    }
    await compare()
    backend.kill()
    await exited
    backend = spawnBackend()
    exited = once(backend, 'exit')
    await waitForBackend()
    await page.reload()
    await compare()
    assert.deepEqual(errors, [])
    console.log('PASS: all five P&L rows match Edge and SQLite before and after FastAPI restart')
  } else if (indicators) {
    await page.getByLabel('Indicator type').selectOption('range')
    for (const window of [2, 3]) {
      await page.getByLabel('Indicator name').fill('Range ' + window)
      await page.getByLabel('Indicator window').fill(String(window))
      await page.getByRole('button', { name: 'Add indicator' }).press('Enter')
      await page.getByText('Range ' + window, { exact: true }).waitFor()
    }
    const verify = async () => {
      await page.getByLabel('Inspect candle').selectOption({ label: '2026-11-09 14:32:00 UTC' })
      await page.waitForFunction(() => {
        const rows = [...document.querySelectorAll('[aria-label="Saved indicator values"] dt')]
        return rows.length === 2 && rows[0].textContent === 'Range 2'
          && rows[0].nextElementSibling.textContent === '5' && rows[1].textContent === 'Range 3'
          && rows[1].nextElementSibling.textContent === '6'
      })
    }
    await verify()
    await page.reload()
    await verify()
    await page.getByLabel('Indicator type').selectOption('range')
    await page.getByLabel('Indicator name').fill('Invalid range')
    await page.getByLabel('Indicator window').fill('0')
    await page.getByRole('button', { name: 'Add indicator' }).press('Enter')
    await page.getByText('Choose a positive whole number for the indicator window.').waitFor()
    await verify()
    assert.deepEqual(errors, [])
    console.log('PASS: Edge fixture Range 2 = 5, Range 3 = 6, persistence after refresh, and zero rejected')
  } else if (replay) {
    await page.getByText(/Yahoo Finance websocket feed: disabled/).waitFor()
    await page.getByRole('button', { name: 'Replay recorded session' }).click()
    await page.getByLabel('Recorded session').locator('option').first().waitFor({ state: 'attached' })
    const count = () => Number(execFileSync(python, ['-B', '-c',
      'import sqlite3,sys; db=sqlite3.connect(sys.argv[1]); print(db.execute("select count(*) from observations").fetchone()[0]); db.close()',
      join(directory, 'observations.sqlite3')], { encoding: 'utf8' }).trim())
    assert.equal(count(), sma ? 8 : 4)
    const assertDisplayed = async (label, expected) => {
      const value = page.getByText(label, { exact: true }).locator('..').locator('dd')
      await page.waitForFunction(([field, text]) => [...document.querySelectorAll('dt')]
        .some(term => term.textContent === field && term.nextElementSibling?.textContent === text),
      [label, expected])
      assert.equal(await value.innerText(), expected)
    }
    if (paper) {
      const press = name => page.getByRole('button', { name, exact: true }).press('Enter')
      const check = async (cash, shares) => {
        await assertDisplayed('Cash', cash)
        await assertDisplayed('Shares held', shares)
      }
      const history = page.getByRole('table', { name: 'Paper order history' })
      await press('Start replay')
      await page.getByText(/Observation 1 of 4/).waitFor()
      await check('$1,000.00', '0')

      await page.getByLabel('Order quantity').fill('4')
      const firstRequest = page.waitForRequest(request =>
        request.method() === 'POST' && request.url().endsWith('/api/paper/orders'))
      await press('Buy shares')
      const buy = (await firstRequest).postDataJSON()
      await history.getByText('pending', { exact: true }).waitFor()
      await check('$1,000.00', '0')
      await press('Next observation')
      await check('$600.00', '4')

      const retry = await page.request.post(vite.resolvedUrls.local[0] + 'api/paper/orders', { data: buy })
      assert.equal(retry.ok(), true)
      assert.equal((await retry.json()).orders.length, 1)
      await page.getByLabel('Order quantity').fill('1')
      await press('Sell shares')
      await history.getByText('pending', { exact: true }).waitFor()
      await press('Next observation')
      await check('$710.00', '3')

      await press('Close position')
      await history.getByText('pending', { exact: true }).waitFor()
      await press('Next observation')
      await check('$1,025.00', '0')
      await press('Sell shares')
      await history.getByText(/rejected/i).waitFor()
      await check('$1,025.00', '0')

      const store = await page.request.get(vite.resolvedUrls.local[0] + 'api/paper')
      const account = await store.json()
      assert.equal(account.orders.length, 4)
      assert.deepEqual(account.orders.filter(order => order.fill).map(order => order.fill.price).sort((a, b) => a - b),
        [100, 105, 110])
      const readLedger = () => JSON.parse(execFileSync(python, ['-B', '-c', `
import json, sqlite3, sys
db = sqlite3.connect(sys.argv[1])
cash = float(db.execute("SELECT cash FROM paper_account WHERE id=1").fetchone()[0])
shares = db.execute("SELECT COALESCE(SUM(shares), 0) FROM paper_positions").fetchone()[0]
fills = db.execute("SELECT CAST(price AS REAL), quantity FROM paper_fills ORDER BY order_id").fetchall()
db.close()
print(json.dumps({"cash": cash, "shares": shares, "fills": fills}))
`, join(directory, 'observations.sqlite3')], { encoding: 'utf8' }))
      const expectedLedger = { cash: 1025, shares: 0, fills: [[100, 4], [110, 1], [105, 3]] }
      assert.deepEqual(readLedger(), expectedLedger)
      backend.kill()
      await exited
      backend = spawnBackend()
      exited = once(backend, 'exit')
      await waitForBackend()
      await page.reload()
      await check('$1,025.00', '0')
      const reopened = await page.request.get(vite.resolvedUrls.local[0] + 'api/paper')
      assert.deepEqual(await reopened.json(), account)
      assert.deepEqual(readLedger(), expectedLedger)
      assert.deepEqual(errors, [])
      console.log('PASS: Edge buy, partial sell, close, idempotent retry, rejection, and backend restart')
    } else if (sma) {
      const expected = [
        ['Unavailable', 'Unavailable', 0],
        ['11.50', 'Unavailable', 0],
        ['8.50', '10.00', 0],
        ['10.00', '10.00', 0],
        ['16.00', '13.00', 1],
        ['13.00', '13.00', 1],
        ['4.00', '9.00', 2],
        ['Unavailable', 'Unavailable', 2],
      ]
      const markers = page.getByRole('list', { name: 'Crossover markers' })
      const apply = page.getByRole('button', { name: 'Apply SMA crossover' })
      const next = page.getByRole('button', { name: 'Next observation' })
      const orders = page.getByRole('table', { name: 'Paper order history' })
      const balances = page.getByLabel('Paper balances')
      await page.getByRole('button', { name: 'Start replay' }).press('Enter')
      for (const [index, [short, long, signals]] of expected.entries()) {
        if (index) await page.getByRole('button', { name: 'Next observation' }).press('Enter')
        await page.getByText(new RegExp('Observation ' + (index + 1) + ' of 8')).waitFor()
        await assertDisplayed('Short SMA', short)
        await assertDisplayed('Long SMA', long)
        await page.waitForFunction(count =>
          document.querySelectorAll('[aria-label="Crossover markers"] li').length === count, signals)
        if (index === 3) {
          await apply.click()
          await page.getByText('No confirmed crossover on this candle.').waitFor()
        } else if (index === 4) {
          const crossoverRoute = '**/api/paper/crossover'
          const queued = Promise.withResolvers()
          await page.route(crossoverRoute, async route => {
            await queued.promise
            await route.continue()
          })
          try {
            await Promise.all([page.waitForRequest(crossoverRoute), apply.click()])
            await page.getByText('Submitting paper order…', { exact: true }).waitFor()
            await next.evaluate(button => button.click())
            assert.equal(await next.isDisabled(), true, 'Replay controls must wait while an order is being queued')
          } finally {
            queued.resolve()
          }
          await orders.getByText('pending', { exact: true }).waitFor()
          assert.equal(await page.getByText(/Observation 5 of 8/).count(), 1,
            'Replay advanced before its crossover order was queued')
          await page.unroute(crossoverRoute)
          assert.deepEqual(await balances.getByRole('definition').allTextContents(), ['$1,000.00', '0'])
          await apply.click()
          await page.getByText('This crossover already has a paper order.').waitFor()
          assert.equal(await orders.locator('tbody tr').count(), 1)
        } else if (index === 5) {
          await orders.getByText('$7.00', { exact: true }).waitFor()
          assert.deepEqual(await balances.getByRole('definition').allTextContents(), ['$993.00', '1'])
        } else if (index === 6) {
          await apply.click()
          await orders.getByText('pending', { exact: true }).waitFor()
        } else if (index === 7) {
          await orders.getByText('$100.00', { exact: true }).waitFor()
          assert.deepEqual(await balances.getByRole('definition').allTextContents(), ['$1,093.00', '0'])
          await page.getByRole('table', { name: 'Profit and loss history' })
            .locator('td:nth-child(8)').filter({ hasText: /^\$93\.00$/ }).first().waitFor()
        }
      }
      await page.getByLabel('Starting cash (USD)').fill('100')
      await page.getByLabel('Shares per buy').fill('2')
      await page.getByRole('button', { name: 'Run backtest', exact: true }).click()
      await page.getByText(/Ending equity \$96\.00.*Return -4\.00%/).waitFor()
      const historicalOrders = page.getByRole('table', { name: 'Simulated orders' })
      await historicalOrders.getByRole('row').filter({ hasText: /buy.*filled.*\$10\.00/ }).waitFor()
      await historicalOrders.getByRole('row').filter({ hasText: /sell.*filled.*\$8\.00/ }).waitFor()
      assert.deepEqual(await balances.getByRole('definition').allTextContents(), ['$1,093.00', '0'])
      await markers.getByText(/Upward crossover.*15:04:00 UTC/).waitFor()
      await markers.getByText(/Downward crossover.*15:06:00 UTC/).waitFor()
      assert.ok(await page.locator('.candle-chart__plot canvas').count() > 0)
      await page.getByLabel('Short SMA window').fill('0')
      await page.getByRole('button', { name: 'Apply moving averages' }).press('Enter')
      await page.getByText(/Choose positive whole numbers/).waitFor()
      assert.equal(await markers.getByRole('listitem').count(), 2)
      await page.getByLabel('Short SMA window').fill('3')
      await page.getByLabel('Long SMA window').fill('4')
      await page.getByRole('button', { name: 'Apply moving averages' }).press('Enter')
      await page.getByLabel('Inspect candle').selectOption({ label: '2026-11-09 15:06:00 UTC' })
      await assertDisplayed('Short SMA', '9.00')
      await assertDisplayed('Long SMA', '10.00')
      await page.getByLabel('Indicator type').selectOption('sma')
      await page.getByLabel('Indicator name').fill('Replay SMA')
      await page.getByLabel('Indicator window').fill('2')
      await page.getByRole('button', { name: 'Add indicator' }).press('Enter')
      await assertDisplayed('Replay SMA', '4')
      await page.getByRole('button', { name: 'Edit Replay SMA window' }).press('Enter')
      await page.getByLabel('New window for Replay SMA').fill('3')
      await page.getByRole('button', { name: 'Save window', exact: true }).press('Enter')
      await assertDisplayed('Replay SMA', '9')
      assert.equal(count(), 8)
      assert.deepEqual(errors, [])
      console.log('PASS: Edge SMA crossover, delayed order, replay fills and P&L, independent backtest, and indicator controls')
    } else {
      for (let pass = 0; pass < 2; pass++) {
        await page.getByRole('button', { name: 'Start replay' }).press('Enter')
        await page.getByText(/Observation 1 of 4/).waitFor()
        for (let step = 2; step <= 4; step++) {
          await page.getByRole('button', { name: 'Next observation' }).press('Enter')
          await page.getByText(new RegExp('Observation ' + step + ' of 4')).waitFor()
          if (step === 3) await assertDisplayed('High', '101.00')
        }
        await page.getByText(/Source 2026-11-09 15:00:20 UTC.*Received 2026-11-09 15:01:03 UTC/).waitFor()
        await page.getByLabel('Inspect candle').selectOption({ label: '2026-11-09 15:00:00 UTC' })
        await assertDisplayed('High', '103.00')
        await assertDisplayed('Close', '101.00')
        await assertDisplayed('Volume', '11 shares')
        assert.equal(count(), sma ? 8 : 4)
      }
      await page.getByLabel('Start (UTC)').fill('2026-11-10T14:30')
      await page.getByLabel('End (UTC)').fill('2026-11-10T21:00')
      await page.getByRole('button', { name: 'Start replay' }).press('Enter')
      await page.getByText('No recorded observations in this range.').waitFor()
      assert.deepEqual(errors, [])
      console.log('PASS: Edge replay twice, late quote timing, close 101, volume 11, unchanged SQLite, and empty range')
    }
  } else if (live) {
    try {
      await page.getByLabel('Inspect candle').locator('option').last().waitFor({ state: 'attached', timeout: 70000 })
    } catch (error) {
      const observations = execFileSync(python, ['-B', '-c',
        'import json,sqlite3,sys; db=sqlite3.connect(sys.argv[1]); print(json.dumps({"count":db.execute("select count(*) from observations").fetchone()[0],"latest":db.execute("select source_time_ms,received_at_utc,json_extract(source_json,\'$.price\'),json_extract(source_json,\'$.transport\') from observations order by id desc limit 1").fetchone()})); db.close()',
        join(directory, 'observations.sqlite3')], { encoding: 'utf8' }).trim()
      console.error('No regular-session candle. Yahoo observations:', observations)
      if (process.env.IST402_FEED_SCREENSHOT) {
        await page.locator('.market-header').screenshot({ path: process.env.IST402_FEED_SCREENSHOT })
      }
      throw error
    }
    const readObservations = () => JSON.parse(execFileSync(python, ['-B', '-c',
      'import json, sqlite3, sys; db=sqlite3.connect(sys.argv[1]); print(json.dumps(db.execute("select id, source_time_ms, received_at_utc, source_json from observations order by id").fetchall())); db.close()',
      join(directory, 'observations.sqlite3')], { encoding: 'utf8' }))
    const displayUtc = value => new Date(value).toISOString().slice(0, 19).replace('T', ' ') + ' UTC'
    const minute = value => Math.floor(value / 60_000) * 60_000
    const currentCandle = page.getByLabel('Inspect candle')
    await currentCandle.locator('option').last().waitFor({ state: 'attached' })
    if (!liveWorkflow) {
      const firstTime = Math.max(...readObservations().map(([, stamp]) => stamp))
      await page.getByLabel('Inspect candle').locator('option').filter({
        hasText: displayUtc(minute(firstTime) + 60_000),
      }).waitFor({ state: 'attached', timeout: 120000 })
      const latest = readObservations().at(-1)
      assert.ok(latest[1] > firstTime)
      assert.equal(JSON.parse(latest[3]).transport, 'websocket')
      console.log('PASS advancing Yahoo source timestamps:', displayUtc(firstTime), displayUtc(latest[1]),
        'latest receipt', latest[2], 'latest price', JSON.parse(latest[3]).price)
    }
    const expectedTime = (await currentCandle.locator('option').last().textContent()).trim()
    await currentCandle.selectOption({ label: expectedTime })
    const displayedClose = Number((await page.getByText('Close', { exact: true }).locator('..').locator('dd').innerText()).replaceAll(',', ''))
    assert.ok(readObservations().some(([, sourceTime, received, raw]) =>
      JSON.parse(raw).transport === 'websocket' && Date.parse(received) - sourceTime >= 0
      && Date.parse(received) - sourceTime <= 120000 &&
      displayUtc(minute(sourceTime)) === expectedTime && Number(JSON.parse(raw).price.toFixed(4)) === displayedClose),
    `Live chart close ${displayedClose} at ${expectedTime} must match a stored observation`)
    console.log('PASS live quote:', expectedTime, 'close', displayedClose)
    if (liveWorkflow) {
      await page.getByRole('button', { name: 'Start paper automation' }).click()
      try {
        const deadline = Date.now() + 20 * 60_000
        const seen = new Set()
        let filled = false
        let skipped = false
        let chatVerified = false
        while (Date.now() < deadline && !(filled && skipped)) {
          const response = await page.request.get(api + '/api/paper/automation')
          assert.ok(response.ok())
          for (const attempt of (await response.json()).attempts) {
            if (!attempt.decision_id || seen.has(attempt.id) || ['queued', 'analyzing'].includes(attempt.status)) continue
            seen.add(attempt.id)
            const record = await (await page.request.get(api + '/api/decisions/' + attempt.decision_id)).json()
            const snapshot = record.snapshot
            assert.equal(snapshot.upstream_transport, 'websocket')
            assert.equal(snapshot.replay, null)
            assert.equal(record.chart_end, snapshot.timestamp)
            assert.ok(record.image_data.startsWith('data:image/png;base64,'))
            const source = readObservations().find(([, stamp, , raw]) =>
              stamp === snapshot.source_time_ms && JSON.parse(raw).transport === 'websocket')
            assert.ok(source)
            const outcome = JSON.parse(execFileSync(python, ['-B', '-c',
              'import json,sys; from pathlib import Path; from backend.voice import decision_summary; print(json.dumps(decision_summary(Path(sys.argv[1]),sys.argv[2])["paper_outcome"]))',
              join(directory, 'observations.sqlite3'), record.id], { cwd: root, encoding: 'utf8' }))
            console.log(JSON.stringify({ decision: record.id, candle: snapshot.timestamp, cutoff: snapshot.cutoff,
              sourceTime: snapshot.source_time_ms, transport: snapshot.upstream_transport, close: snapshot.close,
              sma: [snapshot.short_sma, snapshot.long_sma], crossover: snapshot.crossover,
              cash: snapshot.cash, shares: snapshot.shares, proposal: record.proposal, review: record.review?.verdict,
              status: record.status, visualCrossover: record.visual_crossover, evidence: record.evidence,
              explanation: record.explanation, outcome }))
            if (record.status === 'provider_unconfigured' ||
              (record.status === 'provider_error' && /HTTP (401|403)\b/.test(record.explanation))) {
              throw new Error('Live acceptance pending. ' + record.explanation)
            }
            if (process.env.IST402_LIVE_SAVED_CHAT === '1' && record.review?.verdict && !chatVerified) {
              const chat = await page.request.post(api + '/api/chart-chat', { data: {
                decision_id: record.id,
                message: 'Give the exact decision ID, analyst proposal, reviewer verdict and actual simulated outcome. Include the skip reason or fill quantity and price.',
              } })
              const body = await chat.json()
              if (chat.ok()) {
                assert.equal(body.calls[0].result.decision_id, record.id)
                assert.deepEqual(body.calls[0].result.paper_outcome, outcome)
                assert.ok(body.message.includes(record.id), body.message)
                console.log('PASS live grounded chat:', body.message)
                chatVerified = true
              } else {
                console.log('Live grounded chat unavailable:', chat.status(), body.detail)
              }
            }
            if (outcome.order_status === 'filled') {
              const fillSource = readObservations().find(([id]) => id === outcome.observation_id)
              assert.ok(fillSource && JSON.parse(fillSource[3]).transport === 'websocket')
              assert.equal(Number(outcome.fill_price), Number(JSON.parse(fillSource[3]).price))
              assert.equal(record.review?.verdict, 'accept')
              assert.equal(record.eligible, true)
              filled = true
            } else if (record.review?.verdict && ['no_order', 'ineligible'].includes(attempt.status)) {
              skipped = true
            }
          }
          if (!(filled && skipped)) await delay(2000)
        }
        assert.ok(filled && skipped, 'Live acceptance pending until the model and market produce a checked skip and fill')
      } finally {
        await page.getByRole('button', { name: 'Stop paper automation' }).click()
      }
    }
    if (process.platform === 'win32') {
      execFileSync('powershell.exe', ['-NoProfile', '-Command',
        'Get-CimInstance Win32_Process -Filter "ParentProcessId=' + backend.pid +
        '" | Where-Object CommandLine -Match "backend\.live_feed" | ForEach-Object { Stop-Process -Id $_.ProcessId }'])
      await page.getByText(/Yahoo Finance websocket feed: disconnected/).waitFor()
      console.log('PASS live Yahoo disconnect while dashboard stayed connected')
      const before = readObservations()
      const [, sourceTime, receiptTime, sourceJson] = before[0]
      const firstQuote = JSON.parse(sourceJson)
      await page.getByRole('button', { name: 'Replay recorded session' }).click()
      await page.getByLabel('Recorded session').locator('option').first().waitFor({ state: 'attached' })
      await page.getByRole('button', { name: 'Start replay' }).press('Enter')
      const frame = page.getByText(/Observation 1 of /)
      await frame.waitFor()
      const frameText = await frame.innerText()
      assert.ok(frameText.includes('Source ' + displayUtc(sourceTime)), frameText)
      assert.ok(frameText.includes('Received ' + displayUtc(receiptTime)), frameText)
      const replayClose = await page.getByText('Close', { exact: true }).locator('..').locator('dd').innerText()
      assert.equal(Number(replayClose.replaceAll(',', '')), Number(firstQuote.price.toFixed(4)))
      assert.deepEqual(readObservations(), before)
      console.log('PASS real Yahoo replay: row', before[0][0], firstQuote.id, sourceTime, receiptTime, 'close', replayClose)
    }
  } else {
    await page.getByText('Waiting for Yahoo observations.').waitFor()
    const mark = name => writeFile(join(directory, name), '')
    await mark('begin')
    await page.getByText('AAPL · Yahoo Finance', { exact: true }).waitFor()
    await page.getByText('4 shares', { exact: true }).waitFor()
    await mark('update')
    await page.getByText('11 shares', { exact: true }).waitFor()
    assert.equal(await page.getByLabel('Inspect candle').locator('option').count(), 2)
    await mark('append')
    await page.getByLabel('Inspect candle').locator('option').filter({ hasText: '15:01:00 UTC' }).waitFor({ state: 'attached' })
    const inspector = page.getByLabel('Inspect candle')
    assert.equal(await inspector.locator('option:checked').innerText(), '2026-11-09 15:01:00 UTC',
      'Live inspection should follow the latest completed candle')
    await inspector.selectOption({ label: '2026-11-09 15:00:00 UTC' })
    await page.getByText('11 shares', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Follow latest completed candle' }).click()
    await page.getByText('4 shares', { exact: true }).waitFor()
    assert.equal(await page.getByLabel('Inspect candle').locator('option').count(), 3)
    assert.ok(await page.locator('.candle-chart__plot canvas').count() > 0)

    const readRows = () => JSON.parse(execFileSync(python, ['-B', '-c',
      'import json,sqlite3,sys; db=sqlite3.connect(sys.argv[1]); print(json.dumps(db.execute("select id, source_time_ms, received_at_utc, source_json from observations order by id").fetchall())); db.close()',
      join(directory, 'observations.sqlite3')], { encoding: 'utf8' }))
    const saved = readRows()
    assert.equal(saved.length, 4)
    const [, sourceTime, receiptTime, payload] = saved.at(-1)
    const transport = process.env.IST402_YAHOO_TRANSPORT || 'websocket'
    assert.equal(JSON.parse(payload).transport, transport)
    await mark('stale')
    await page.getByText(new RegExp('Yahoo Finance ' + transport + ' feed: stale')).waitFor()
    await mark('disconnect')
    await page.getByText(new RegExp('Yahoo Finance ' + transport + ' feed: disconnected')).waitFor()
    const displayed = value => new Date(value).toISOString().slice(0, 19).replace('T', ' ') + ' UTC'
    const close = page.getByText('Close', { exact: true }).locator('..').locator('dd')
    assert.equal(Number(await close.innerText()), 104)
    await page.getByRole('button', { name: 'Replay recorded session' }).click()
    await page.getByLabel('Recorded session').locator('option').first().waitFor({ state: 'attached' })
    await page.getByRole('button', { name: 'Start replay' }).click()
    await page.getByText(/Observation 1 of 4/).waitFor()
    for (let step = 2; step <= 4; step += 1) {
      await page.getByRole('button', { name: 'Next observation' }).click()
      await page.getByText(new RegExp(`Observation ${step} of 4`)).waitFor()
    }
    const frame = await page.getByText(/Observation 4 of 4/).innerText()
    assert.ok(frame.includes('Source ' + displayed(sourceTime)), frame)
    assert.ok(frame.includes('Received ' + displayed(receiptTime)), frame)
    assert.equal(Number(await close.innerText()), 104)
    assert.deepEqual(readRows(), saved)
    assert.deepEqual(errors, [])
    console.log('PASS: chart updates, stale and disconnected states, same-recording replay, and unchanged SQLite rows')
  }
} catch (error) {
  if (page) console.error(await page.locator('body').innerText())
  throw error
} finally {
  await browser?.close()
  await vite?.close()
  if (backend.exitCode === null && backend.signalCode === null) {
    if (process.platform === 'win32') {
      try {
        execFileSync('taskkill.exe', ['/PID', String(backend.pid), '/T', '/F'], { stdio: 'ignore' })
      } catch {
        backend.kill()
      }
    } else {
      backend.kill()
    }
  }
  await exited
  await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
