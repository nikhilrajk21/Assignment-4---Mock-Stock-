# Verify the classroom Decisions rule with a live provider

Use synthetic one-minute candle charts and the existing classroom assessment function. Verify that two rising closes produce LONG, two falling closes produce SHORT, mixed directions produce WAIT, and an explicit stale flag produces WAIT even with two rising candles. Compare the returned choice and the probability for that choice with each expected result. Record any authentication failure separately from the provider’s valid WAIT answer. No paper orders are part of this check.
