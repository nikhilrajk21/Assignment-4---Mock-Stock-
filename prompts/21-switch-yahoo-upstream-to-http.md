# Switch Yahoo market-data ingestion to HTTP

Use the existing pinned `yfinance` package to fetch Yahoo Finance quotes over HTTPS for AAPL. Keep the existing live toggle and persist fresh, timestamped observations through the same SQLite recorder. Exercise actual provider access, stale quotes, chart updates, and an upstream outage. Keep previously recorded sessions replayable and document any differences between polled and streaming data.
