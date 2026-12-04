# AI use for Assignment 4.2

Codex assisted with reviewing the course activities and existing project, defining verification steps, implementing changes, and checking the app. The user set the project scope and asked to include the classroom Decisions API and Agents SDK work in the Part 4.2 milestone.

The chart assessment uses the OpenAI Decisions API with `gpt-6-luna`. The chart chat worker is configured to use `gpt-6-luna` by default through the Agents SDK. Local fixture checks use controlled responses. The verification log records provider and fixture evidence separately.

- [Prompt 15](prompts/15-verify-baseline-and-backtest.md) covers the market baseline and strategy work.
- [Prompt 17](prompts/17-verify-classroom-decisions.md) records the four synthetic candle cases used to verify the classroom rule with the live provider.
- [Verification evidence](docs/verification.md#prompt-15--part-41-baseline-check-and-historical-strategy) connects expected outcomes, changes, observed results, and remaining limitations.

## Assignment 4.3

Codex assisted with the WebSocket migration, live eligibility checks, saved-decision chat and chart display, browser regression tests and this review draft. The student specified fresh WebSocket data for the demonstration and approved one live grounded-chat request. A delayed browser request exposed the replay timing issue. Codex added the regression and the wait for analysis. Model answers used in controlled tests are fixtures. Separate live-market checks verified the model vision, checked skip, simulated fill, and grounded text. The demonstration video and physical audio exchange remain pending.

[Prompt 23](prompts/23-live-websocket-and-checked-decisions.md) and [verification log](docs/verification.md#prompt-23--fresh-websocket-decisions)

## Tools and models used for the cumulative submission

- OpenAI Codex in the Codex desktop app served as the coding agent and editing environment for the compliance review and submission revisions. GPT-6.2 Sol read the rubric, reviewed the repository, ran checks, and drafted report and evidence updates. Playwright and Microsoft Edge ran the browser checks and recorded the controlled Part 4.2 demonstration.
- The application uses `gpt-6-luna` through OpenAI Decisions to interpret chart images, propose a paper action, and review the proposal. Local checks compare the model's chart answer with the backend SMA signal and validate eligibility before the paper account can act.
- The classroom chart-chat worker uses the OpenAI Agents SDK with `gpt-6-luna` by default. Part 4.3 added a separate saved-decision chat path through the OpenAI Responses API, also defaulting to `gpt-6-luna`. This path answers questions from the selected saved decision and its linked simulated outcome.
- The live speech feature uses OpenAI GPT-Live (`gpt-live-1`) over WebRTC. It receives the selected decision summary and the linked outcome and replies by audio. Physical microphone and speaker verification on the presentation device remains open.
