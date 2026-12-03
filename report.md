# Part 4.3 - Live decisions and simulated outcomes

**Review draft.** On December 3, regular-session AAPL WebSocket timestamps advanced and Edge rendered the matching candle. Stopping the upstream worker produced a visible disconnect, and replay reproduced the saved observation. With updated provider credentials, the live workflow froze the completed 16:04 UTC candle at $345.45 with short SMA 345.30 and long SMA 345.25833. The model saw no crossover and proposed waiting. The reviewer accepted it. The linked outcome recorded no order with $1,000 cash and zero shares.

The workstation freezes the chart image, completed-candle indicators and paper-account context. It checks the analyst proposal against the crossover, obtains an independent review and links a simulated fill or skip to the decision ID. Chat and voice read that result. The exported chart preserves the symbol, interval and cutoff alongside the saved PNG.

I asked live chat to explain the saved 16:04 UTC decision. It returned the saved ID, the `wait` proposal, the `accept` verdict, and the result of no order with $1,000 cash and zero shares. The paper account state matched before and after chat. The physical microphone and speaker test remains pending.

I also observed an approved buy at the 16:09 UTC candle. The short SMA crossed above the long SMA at 345.33 versus 345.28667. The chart response agreed with that signal and the reviewer accepted the proposal. The simulator bought one share at $345.54 on the next eligible WebSocket quote. At the fill, the ledger showed $654.46 cash, one share, and zero realized and unrealized P&L.

A controlled replay test held the decision request open. The Next control was still enabled, exposing the next price before the order could be queued. Replay now waits for the check. In the regression, a short SMA of 16 crossed above a long SMA of 13. A reviewed buy filled four simulated shares at $100 on the next observation, leaving $600. A separate reviewer veto created no order. These are regression examples.

## Demonstration and release

Capture one 30-60 second clip on fresh Yahoo WebSocket data. Show the source time and SMA, checked decision and ledger result, the saved chart, grounded chat and a brief audible exchange. Mention the delayed-request test while showing the decision or fill. End voice and show microphone release.

Candidate commit, candidate CI run and accessible video link are pending review and recording. Only this report is intended for Canvas after those references have been verified.

[Published starting commit](https://github.com/nikhilrajk21/Assignment-4---Mock-Stock-/commit/fa772308fff77b4eb37efb4a1546b7f778c0c5db) | [Verification evidence](docs/verification.md#prompt-23--fresh-websocket-decisions) | [AI use](AI-USE.md)
