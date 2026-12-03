# Verify that chart chat compares the recorded decisions

Run the chart chat acceptance test against synthetic market data. Check that the rules request calls only the rules tool. Have the live agent assess two chart times and compare them, pairing each time in its reply with the exact choice returned by the corresponding assessment tool. Check the paper orders and fills directly in the disposable SQLite database. If the live worker is unavailable, report the API status and the reason from the application. Keep the separate stubbed check for frozen chart times, fresh chats and worker failure.
