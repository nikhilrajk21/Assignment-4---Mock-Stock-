# AI use for Assignment 4.2

Codex assisted with reviewing the course activities and existing project, defining verification steps, implementing changes, and checking the app. The user set the project scope and asked to include the classroom Decisions API and Agents SDK work in the Part 4.2 milestone.

The chart assessment uses the OpenAI Decisions API with `gpt-6-luna`. The chart chat worker is configured to use `gpt-6-luna` by default through the Agents SDK. Local fixture checks use controlled responses. The verification log records provider and fixture evidence separately.

- [Prompt 15](prompts/15-verify-baseline-and-backtest.md) covers the market baseline and strategy work.
- [Prompt 17](prompts/17-verify-classroom-decisions.md) records the four synthetic candle cases used to verify the classroom rule with the live provider.
- [Verification evidence](docs/verification.md#prompt-15--part-41-baseline-check-and-historical-strategy) connects expected outcomes, changes, observed results, and remaining limitations.

## Assignment 4.3

Codex assisted with the WebSocket migration, live eligibility checks, saved-decision chat and chart display, browser regression tests and this review draft. The student specified fresh WebSocket data for the demonstration and approved one live grounded-chat request. A delayed browser request exposed the replay timing issue. Codex added the regression and the wait for analysis. Model answers used in controlled tests are fixtures. Separate live-market checks verified the model vision, checked skip, simulated fill, and grounded text. The demonstration video and physical audio exchange remain pending.

[Prompt 23](prompts/23-live-websocket-and-checked-decisions.md) and [verification log](docs/verification.md#prompt-23--fresh-websocket-decisions)
