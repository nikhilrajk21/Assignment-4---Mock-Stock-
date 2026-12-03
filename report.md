# Assignment 4.3 — Live decisions and simulated outcomes

**Submission draft.** Demonstration video, physical microphone and speaker testing, and the separate instructor-facing vision walkthrough are pending.

- **Software release:** [`1659ccf406a00b175dec8327d7d9ecf74951b107`](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/commit/1659ccf406a00b175dec8327d7d9ecf74951b107)
- **GitHub Actions:** [Workstation smoke test passed for the software release](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/actions/runs/47187018645)
- **Repository:** [Assignment 4 on GitHub](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-)

## What I built

The Vue workstation plots regular-session AAPL candles from Yahoo Finance WebSocket observations. FastAPI records each source timestamp and receipt time in SQLite, detects stale or disconnected feeds, and can replay the recorded observations. The decision pipeline freezes a completed candle, its SMA values, the chart PNG, and the simulated account state. An analyst reads the chart and proposes an action. A reviewer checks the proposal, and the application independently compares the chart answer with the calculated crossover. Eligible orders wait for the next fresh quote. Each fill or skip is linked to the saved decision. [Design pipeline](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/blob/1659ccf406a00b175dec8327d7d9ecf74951b107/docs/design-pipeline.md#L84)

## Regular-session evidence

- **Feed and replay.** On December 3, Yahoo source time advanced from 17:58:41 to 17:59:00 UTC. The 17:59 candle close of $345.625 matched a saved observation. Stopping the upstream worker showed a disconnect. Replay reproduced the earlier quote and preserved the SQLite rows. [Live session evidence](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/blob/1659ccf406a00b175dec8327d7d9ecf74951b107/docs/verification.md#L407)
- **Vision, review, and fill.** On the 18:05 UTC candle, the short SMA crossed above the long SMA at 345.66 versus 345.6376. The live model identified the same crossover on the saved PNG, the reviewer accepted BUY, and the next eligible WebSocket quote filled one simulated share at $345.65. The ledger showed $654.35 cash and one share. [Live fill evidence](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/blob/1659ccf406a00b175dec8327d7d9ecf74951b107/docs/verification.md#L417)
- **Skip and grounded text.** For the 16:04 UTC candle, the model and computed indicators agreed there was no crossover. The reviewer accepted WAIT. Chat returned the exact saved decision ID and explained that no order was placed, with $1,000 cash and zero shares. The paper account matched before and after chat. In a separate live case, the application rejected a visual crossover that conflicted with the calculated result. [Decision and chat evidence](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/blob/1659ccf406a00b175dec8327d7d9ecf74951b107/docs/verification.md#L383)

## Controlled tests and design revision

I delayed the automation request in a controlled browser test. **Next observation** stayed enabled, so replay could expose the next price before automation queued the checked order. The revised controls wait for analysis before allowing replay to advance. The regression holds the request open, asserts that Next is disabled, then verifies the fill at the next eligible observation. Controlled checks also covered a reviewer veto, malformed and unavailable provider responses, stale observations, and microphone failure handling. The release suite passed eight unit tests, the controlled API and browser checks, and the production build. [Replay code](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/blob/1659ccf406a00b175dec8327d7d9ecf74951b107/frontend/paper-automation.mjs#L110) · [Browser regression](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/blob/1659ccf406a00b175dec8327d7d9ecf74951b107/frontend/scripts/smoke-live.mjs#L345) · [Release review](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/blob/1659ccf406a00b175dec8327d7d9ecf74951b107/docs/verification.md#L419)

Codex assisted with implementation, debugging, verification, and this report draft. OpenAI Decisions provided chart interpretation and the analyst and reviewer responses. OpenAI Responses supplied the read-only answer from the selected saved decision. The application limits trading to the local paper ledger. [AI-use disclosure](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/blob/1659ccf406a00b175dec8327d7d9ecf74951b107/AI-USE.md#L11)

## Reproduce and complete the demonstration

Check out the software release above and follow the pinned setup instructions. Run the fixture tests first. For live verification, use a regular Nasdaq session and a configured local provider key. Fresh Yahoo quotes and completed candles are required for live decisions, and fills depend on the simulated strategy conditions. A fixture pass covers reproducible behavior under the configured test inputs. [Setup and smoke tests](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/blob/1659ccf406a00b175dec8327d7d9ecf74951b107/README.md#L9) · [Live walkthrough](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/blob/1659ccf406a00b175dec8327d7d9ecf74951b107/README.md#L75)

**Video Link — Pending.** Add an accessible link to the 30–60 second demonstration after recording and checking playback access. Show the Yahoo source time, a completed candle and its SMAs, the reviewed outcome, and an explanation grounded in the saved decision. Include one design revision and the brief two-way audio exchange.

- **Physical microphone and speaker UAT — Pending.** Verify spoken input, audible replies, and microphone release on the demonstration device.
- **Separate vision walkthrough — Pending.** Show the saved PNG, symbol, interval, and cutoff in the instructor-facing walkthrough. The live chart interpretation and checked outcome are recorded above.
