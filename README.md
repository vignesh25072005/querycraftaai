# QueryCraft AI + DataCraft

Local analytics workspace for Python 3.11–3.13. The main app uses Python's standard library and browser JavaScript. No npm, pip, API key or database installation is required for the sample, CSV, SQLite, direct SQL and statistical workflows.

## Launch on Windows
Extract the entire ZIP. Double-click Start.bat beside server.py. Keep the terminal open. Visit http://127.0.0.1:8787 if the browser does not open. Stop with Ctrl+C. Alternatively open PowerShell in the folder that contains server.py and run:

    py -3.12 server.py

macOS and Linux users can run python3 server.py. Use --no-browser to suppress automatic opening. If port 8787 is in use, stop the previous instance.

## First five minutes
1. The starter workspace generates Nova Retail, a synthetic 2025 shop with 12,000 orders, 1,000 customers and 10 products. Monetary fields are INR. Revenue is the discounted line total. Profit is simulated.
2. Click Revenue by city, then open SQL editor to see the JOIN. Change the query, run it and star it. View Table, export CSV, or switch the chart type. Scatter needs two numeric fields. Use Print / PDF and choose Save as PDF to capture the current view.
3. Open Import data and choose Practice_Sales.csv from the extracted folder. DataCraft starts automatically. The file has 252 records, including a duplicate row and one missing profit. Select city under Group by, revenue under Measure and SUM under Calculation. Click Analyze. For Hyderabad only, choose city in the filter and enter Hyderabad. Clear the filter for all cities.
4. DataCraft uses the entire table for grouped queries (top 50 groups by descending measure). COUNT counts rows. Use numeric measures for SUM and AVG. The quality summary is separate, using the first 5,000 rows or about 4 MB, independent of filters. It treats SQL NULL as missing, computes exact duplicate rows, descriptive statistics, IQR flags and pairwise Pearson correlations. These are descriptive, not causal findings.
5. Open in SQL editor transfers the generated analysis. Use the sidebar to inspect schemas. Query history stores SQL locally in your browser. Remove entries there. Loading a different dataset clears AI conversation context.

## Actual generative AI
The top-right selector starts in Local rules. It is deterministic and supports the suggestion chips, basic sample aggregates, Preview table, Count rows and simple Average / Sum / Minimum / Maximum column requests. It may omit unsupported conditions. Review SQL. Select a language model for free-form requests, two-turn context, AI explanation, AI observations and one automatic SQL repair attempt. No silent fallback. The AI generates SQLite SELECTs using the schema; no custom model training or embedding database is needed.

### Ollama on your computer
Install Ollama, then run the following in a terminal:

    ollama pull qwen2.5-coder:7b
    ollama list

Keep Ollama running. If it is not already serving, run ollama serve. Select Ollama in the app. For less memory, pull a smaller compatible model and set OLLAMA_MODEL to its installed name in .env. The model server must be on 127.0.0.1 port 11434. Model files are separate.

### Gemini
Copy .env.example to .env beside server.py, add your own GEMINI_API_KEY and set GEMINI_MODEL to a model ID enabled for your account. The example ID may need changing. Save the file and choose Gemini in the app. Settings are read per request. Quotas and charges may apply. Never commit .env. Only use approved data. Gemini receives schema, question, recent question/SQL context and any SQL correction details. Explain sends SQL. Analyze with AI sends column names and up to 30 returned rows (truncated to 10,000 JSON characters) after confirmation. Local highlights are computed from returned rows. Always review AI answers.

Try "Rank cities by total profit for the third quarter of 2025, highest first" then "Break down the top city by category". For the practice file ask "Compare average revenue by channel excluding rows with missing profit".

## Data handling
Use trusted UTF-8 CSV files with unique headings (100,000 records maximum) or standalone SQLite databases (ordinary tables only, up to 30 tables and 100 fields per table). Maximum file size 20 MB. CSV imports use the table dataset. Empty fields become NULL. Leading zeros are retained as text. Export standalone SQLite snapshots with all writes committed. Uploaded snapshots remain in data/ until removed manually. Close the app and remove a snapshot's .db and matching .txt to clear it. Demo data regenerates automatically when demo.db is absent.

Optional local MySQL import runs a one-time SELECT on one table (up to 10,000 rows) from 127.0.0.1:3306, then converts it to a SQLite snapshot. Use a dedicated read-only MySQL account. Credentials are used for that request only. Install into the same Python interpreter:

    py -3.12 -m pip install mysql-connector-python
    py -3.12 server.py

Queries always run on read-only SQLite snapshots. The app restricts SQL statements, functions and tables and interrupts long-running SQLite work after roughly five seconds. This local single-user prototype has no production authentication or sandbox. Keep it on localhost and avoid untrusted databases. Results cap at 500 rows or about 4 MB. CSV downloads contain returned rows only, with formula-like text prefixed by an apostrophe. Charts show a labeled subset. Print on the chart view for a short report.

## Files and checks
core.py handles storage, profiling and local SQL. server.py serves web/ and handles model calls, optional import and HTTP endpoints. web/app.js manages UI state and web/charts.js draws SVG charts. Run python -m unittest for six automated tests covering demo queries, imports, profile quality, read restrictions and mocked model behavior. External providers, MySQL, graphical rendering and the Windows shell require local verification.
