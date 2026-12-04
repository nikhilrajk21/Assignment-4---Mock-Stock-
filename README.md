# Assignment 4: Financial Knowledge and Market Understanding

This local application is for learners who want to build financial knowledge and better understand markets. The initial goal is to help learners explore financial concepts and relate them to how markets work. Learners can inspect synthetic or recorded AAPL candles, compare indicators, replay a session, and follow decisions and trades in a simulated paper account.

## Stack and prerequisites

Reuse Python 3.12.6 with FastAPI 0.104.1 and Uvicorn 0.24.0. The frontend uses Vue 3.5.27 and Vite 7.3.1. Node.js 24.20.0 and npm 11.19.0 were verified.

## Running locally

From the project root in PowerShell 7, restore packages as needed with `python -m pip install -r backend/requirements.txt` in the existing Python environment and `npm.cmd --prefix frontend ci`. With ports 8000 and 5173 free, run:

```powershell
pwsh -NoProfile -File .\scripts\check-proxy.ps1 -LeaveRunning
```

This starts both services, checks the proxy, and leaves the services running. Open [the Vue frontend](http://127.0.0.1:5173/) to see the candle chart, aligned volume, and candle inspector.

With `IST402_YAHOO_LIVE=0`, the market chart opens on the built-in synthetic candles even when SQLite has no recordings. At **1 minute**, select the completed **November 9, 2026, 14:32 UTC** candle and choose **Ask about chart** to create a decision for voice testing. The sample pairs synthetic market data with the configured model and live speech services. **Replay recorded session** uses observations already saved to SQLite.

To stop both services, run the `Stop-Process -Id` command printed by the script with the process IDs for that run.

For a repeatable HTTP check that stops both services when it finishes, omit `-LeaveRunning`.

### Start or stop one service

Run these PowerShell commands from the project root. Start only the service whose port is free. The returned process object gives you the ID to use when stopping it.

```powershell
# FastAPI on 127.0.0.1:8000
$backend = Start-Process -FilePath (Get-Command python).Source -ArgumentList '-B','-m','uvicorn','backend.main:app','--host','127.0.0.1','--port','8000' -WorkingDirectory (Get-Location).Path -WindowStyle Hidden -PassThru

# Vue on 127.0.0.1:5173
$frontend = Start-Process -FilePath (Get-Command node).Source -ArgumentList 'node_modules/vite/bin/vite.js' -WorkingDirectory (Join-Path (Get-Location).Path 'frontend') -WindowStyle Hidden -PassThru
```

If you started both with the script above, use the backend or frontend PID it printed in place of `$backend.Id` or `$frontend.Id`.

```powershell
# Stop FastAPI, then check the proxy while Vue is still running
Stop-Process -Id $backend.Id
Invoke-WebRequest -Uri 'http://127.0.0.1:5173/api/health' -SkipHttpErrorCheck

# Stop Vue when finished
Stop-Process -Id $frontend.Id
```

The proxy returned HTTP 500 with an empty body after FastAPI stopped. To restore the connection while Vue is running, rerun the FastAPI start command and check the proxy again. Expect HTTP 200 with `{"status":"ok"}`.

## Record market observations

Initialize the local SQLite database and capture one AAPL observation from the project root:

```powershell
python -B -m backend.observations
python -B -m backend.yahoo_probe AAPL --timeout 25 --database backend/data/observations.sqlite3
```

The database is `backend/data/observations.sqlite3`. The live probe uses yfinance 1.8.0. The recorder compares decoded source fields as canonical JSON. An exact repeat keeps the first row and its receipt time, even when JSON keys arrive in a different order. A distinct message at the same source time gets a separate row. The observed Yahoo payload provides no explicit revision link. Read each ID once, in ID order for replay or source-time order to reconstruct market time.

## Candle timeframes

The history route serves the synthetic AAPL fixture. Use `GET /api/history?timeframe=5m` for a five-minute view. Supported timeframes are `1m`, `5m`, `15m`, `1h`, and `1d`. Append `include_metadata=true` to see elapsed and covered minutes separately from the candle data. An optional UTC `as_of` limits the fixture to minutes completed by that time.

Install the calendar package in the existing Python environment with `python -m pip install pandas-market-calendars==5.6.0` if needed. The Nasdaq calendar supplies the regular session open and close, including early closes and UTC offset changes.

## Live chart

1. From the project root, copy `.env.example` to `.env` if `.env` does not exist. In an existing `.env`, set `IST402_YAHOO_LIVE=1`. A PowerShell environment variable with the same name takes precedence. Yahoo Finance access through `yfinance` uses no account or API key.
2. During a regular Nasdaq session, run `python -B -m backend.yahoo_probe AAPL --timeout 25`. A successful response with `fresh: true` confirms a recent quote. The probe leaves SQLite untouched unless you supply `--database`.
3. Restart FastAPI and open Vue. With `IST402_YAHOO_LIVE=1`, FastAPI subscribes to AAPL using Yahoo Finance WebSocket and sends updates over the workstation's browser WebSocket. The chart displays the upstream transport, status and source time. While it waits for its first quote, the live chart stays empty. An outage retains the candles received during this run. Earlier observations remain available through **Replay recorded session**.

The default `IST402_YAHOO_TRANSPORT=websocket` accepts quotes with source age from zero through 120 seconds. Silence for 60 seconds ends the worker. Set `IST402_YAHOO_TRANSPORT=http` and restart for a labeled HTTPS diagnostic. This samples the regular-market price about every 30 seconds. Volume is estimated from the cumulative share count when available.

The live chart and live decision snapshot use the latest observed regular session for intraday candles and SMAs. The inspector follows the newest completed candle. Use **Inspect candle** to select an older candle and **Follow latest completed candle** to resume following. A forming candle remains visible on the chart while the inspector follows the latest completed candle. Daily candles retain their multi-session history.

### Part 4.3 live walkthrough

Use a new `IST402_OBSERVATIONS_DB` path for the demo account. Launch during the regular Nasdaq session with WebSocket enabled and a backend `OPENAI_API_KEY`. Let the one-minute chart accumulate completed candles and SMA values. Start **Paper automation** to review newly completed candles. The history shows the decision ID, proposal, reviewer verdict and fill or skip. An approved trade waits for a subsequent fresh WebSocket quote. Stop automation when the examples are captured.

Under **Discuss a decision**, refresh and select the history's decision ID. Expand **View saved chart and decision** to inspect the exact PNG, symbol, interval, cutoff, source time and explanation. Ask chat what happened to the account with the saved decision attached and the current chart unchecked. Saved-decision chat uses the Responses API directly. Start voice, ask about the same result, compare the audible reply with the ledger, then end voice and check microphone release.

Voice uses the selected saved decision even when the chart is empty or the market is closed. If Chrome offers multiple microphones, select the physical input before starting. If the list is missing, allow microphone access on the first attempt, then end the session and select a device. Wait for **Connected**, speak, and check for **Microphone input detected** and a **You** transcript. If an **Assistant** transcript appears without sound, check the audio player and system output device.

For the 30–60 second submission video, show the regular-session source time and completed candle, the SMA signal and reviewed paper outcome, and the matching saved chart and grounded response. Include a short two-way voice exchange and say why replay waits for a reviewed decision. Show or link evidence of the live feed entering a visible outage and replaying the same saved observations, with each mode identified on screen.

For a separate disposable market-hours check, run `node frontend/scripts/smoke-live.mjs --live-workflow`. It prints the decision and linked SQLite outcome and waits up to 20 minutes after the first quote for a checked fill and skip. The market and model determine whether either occurs. This test removes its temporary database at exit. Use the normal workstation for a lasting demo record.

Run the repeatable Edge test from the project root with `node frontend/scripts/smoke-live.mjs`. It launches both services on isolated ports, uses a temporary database and simulated upstream updates, and shuts down the test processes. Append `--live` for the separate live Yahoo check. That check requires a matching quote during the regular trading session.

## Replay a recording

With the Yahoo feed disabled, open Vue and choose **Replay recorded session**. Select a stored symbol and session, adjust the UTC range if needed, and choose **Start replay**. Use **Next observation** and **Previous observation** to follow the original receipt order. The chart shows both source and receipt time. Select **Return to market chart** to leave replay.

Run the disposable replay browser check with `node frontend/scripts/smoke-live.mjs --replay`.

Run `node frontend/scripts/smoke-live.mjs --volume-reference` to check that a historical reference displays its retrieval time and leaves the recorded volume unchanged. The default check uses a disposable recording and a controlled reference response. To repeat the original Yahoo comparison, set `IST402_VOLUME_RECORDING` to the SQLite recording that contains the November 13, 2026 AAPL session around 16:20 UTC. That mode requests Yahoo historical volume and depends on provider availability.

## Paper account

The local simulated account starts with $1,000. Buy and Sell take whole-share quantities. Close exits the position. Orders wait for the next eligible quote after submission and pay zero fees. In replay, advance the recording to make a new quote eligible. The simulator rechecks cash and shares at the fill and commits the fill and balance changes in one SQLite transaction. A retry uses the original request ID.

Run the disposable account check with `node frontend/scripts/smoke-live.mjs --paper`.

## Chart decisions, automation, and voice

In the chart, select a completed candle and choose **Ask about chart**. FastAPI saves the frozen snapshot and captured chart, records the analyst's proposal and the reviewer's verdict, and independently validates the result. A manual question creates no order.

The automation panel controls the simulated account. Set the buy and partial sale quantities and start automation to analyze each newly completed candle. An approved, validated order waits for an eligible quote. A decision more than five minutes old cannot fill. Stop automation to cancel pending automated orders and prevent an in-flight model reply from submitting one. The history links the chart decision to the review, fill or skip, and resulting account balance.

Select a saved decision and start voice to discuss the recorded findings and account outcome. Allow microphone access and use **End voice** to release it. FastAPI uses its `OPENAI_API_KEY` environment variable for live model requests. Set it in the project-root .env file or in the environment that starts FastAPI. A value already present in the process environment takes precedence. Restart FastAPI after changing the file.

## Workstation SmokeTest

### Part 4.2 strategy and backtest

In recorded replay, select a completed candle and choose **Apply SMA crossover** in the paper account. The backend recalculates the configured crossover from the observations visible at the replay step. A confirmed upward cross can queue a buy while flat. A confirmed downward cross can queue a close while holding shares. Repeating a signal cannot create a second strategy order. Advance replay to supply the next eligible observation and inspect the fill and the profit and loss table.

The **Historical SMA backtest** panel can run a synthetic example or an uploaded CSV with `timestamp`, `open`, and `close` columns. Use increasing one-minute timestamps with explicit time zones and completed bars. The backtest starts with its own balance, evaluates the signal at each close, and models zero-fee fills at the next available bar's open. Uploaded historical values may reflect later revisions. To reconstruct bars from the saved Yahoo recording using data available at each minute close, run `python -B -m scripts.export_recorded_backtest DB_PATH AAPL START_UTC END_UTC` and save the CSV output.

The chart estimates Yahoo volume from consecutive cumulative-counter observations. Selecting **Compare with Yahoo historical volume** on a completed one-minute candle fetches the separately published bar and displays its retrieval time. This comparison leaves recorded replay data intact.

### Classroom chart assessment and chat

**Assess two completed candles** uses the image of the selected one-minute chart and displays LONG, SHORT, or WAIT with the probability returned for that choice when available. The chart assistant uses the same classroom rules and can explain them or call the chart assessment tool. In chat, compare assessments after moving to another replay time. The tool details show each actual chart time and output.

The chat worker uses an isolated `.agent-venv` (or the interpreter provided by `IST402_AGENT_PYTHON`) and the backend's `OPENAI_API_KEY`. The isolated environment needs `openai-agents==0.24.0` and `openai==3.52.0`. It runs `backend.agent_worker` without order tools. Each chat has its own history and lasts until FastAPI restarts or the app expires it. Use **New chat** to start an empty conversation.

Run `python -B -m scripts.verify_backtest` and `python -B -m scripts.verify_chart_chat` for known results and conversation bridge checks. The browser suite also exercises replay SMA orders and the historical backtest panel. The bridge check uses a stub worker. Once the isolated worker and provider access are configured, run `node frontend/scripts/smoke-live.mjs --chart-chat-live` from the project root. It checks rule lookup, assessments at two chart times, their comparison in one conversation, and an empty order history.

From the project root, run:

```powershell
node frontend/scripts/smoke-workstation.mjs
```

The test runs FastAPI and Vue on isolated ports with disposable SQLite accounts and controlled market and model replies. It opens a real browser, checks SMA editing, chart capture and provider failure, automated paper fills and stop behavior, and voice startup failure. It stops the browser and services and exits with a nonzero status on failure. It uses Edge on Windows and Playwright Chromium on Linux. The GitHub Actions workflow uses the same command on pushes and pull requests.

Live checks run separately. Use `node frontend/scripts/smoke-live.mjs --live` during a Nasdaq regular session for the live Yahoo check. Use `python -B -m scripts.verify_decisions --live` and `node frontend/scripts/smoke-live.mjs --chart-decision --live` with a working backend key. To verify live speech, open localhost with a physical microphone and speaker. Select a saved decision and ask “What did the agents decide for this symbol?” and “What happened to the paper account?” Compare both replies with the stored decision and linked fill or skip, then end the session and verify microphone release.

## Folder map

```text
Assignment 4/
|-- .github/workflows/workstation-smoke.yml
|-- README.md
|-- AGENTS.md
|-- backend/
|   |-- data/sample-candles.csv
|   |-- main.py
|   |-- requirements.txt
|   '-- Python modules for market data, indicators, decisions, voice, and paper trading
|-- frontend/
|   |-- index.html
|   |-- package.json
|   |-- package-lock.json
|   |-- vite.config.mjs
|   |-- Vue chart and workstation modules
|   '-- scripts/
|       |-- smoke-live.mjs
|       '-- smoke-workstation.mjs
|-- docs/
|   |-- design-pipeline.md
|   |-- prompt-checklist.md
|   '-- verification.md
|-- prompts/
|   '-- 20 guidance files, 01 through 14 with lettered steps
|-- scripts/
|   '-- Service, replay fixture, and decision verification scripts
'-- handoffs/
    |-- create-handoff.md
    '-- current.md
```
