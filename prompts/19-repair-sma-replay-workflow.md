# Repair and verify the SMA crossover workflow

Use the documented Part 4.2 acceptance flow from the replay crossover through the paper fill, account result, and backtest. Reproduce any discrepancy through the normal browser controls. Correct the affected implementation and verify that a slow paper-order request cannot be overtaken by replay navigation. Trace both fills and balances and verify that the independent backtest leaves the replay account unchanged.
