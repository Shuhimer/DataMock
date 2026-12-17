# User guide

English · [한국어](ko/user-guide.md) · [日本語](ja/user-guide.md)

## Workspace

Use the sidebar to switch between schema design, preview, and export. Opening a new dataset or template replaces the current schema. Choose **Save schema** first to keep a reusable JSON copy. DataMock also remembers your current schema when browser storage is available. Click a column name or its settings icon to edit it. The actions menu lets you duplicate, move, or delete a column.

The language selector changes the interface and this guide. Choose **Edit settings → Data locale** to change the language used to generate data. You can work in English while generating Japanese customer names.

## Generator rules

- A sequence uses a starting value and step. Prefix/suffix identifiers use a padded counter starting at one.
- In a pattern, `#` generates a digit and `?` generates a letter. The random string generator accepts a length.
- Enter enumeration values and their weights one per line. Weights must be nonnegative and have a positive sum. The engine normalizes them.
- Choose a distribution and set its parameters. Its sample histogram updates as you edit. Null, outlier, and duplicate row percentages are entered from 0 to 100. For a normal distribution, use the mean and standard deviation. For a beta distribution, use α and β. Optional minimum and maximum bounds clip samples, so values can accumulate at the boundaries.
- Unique values are available for sequences, prefixed counters, UUIDs, enumerations sampled without replacement, and random integers with a sufficiently large range. Uniqueness conflicts with null injection, outlier injection, and duplicate rows.
- Generated email addresses and URLs use example.com. Synthetic names, addresses, or phone numbers may coincide with real information.

## Model related columns

In **Manufacturing → Process Measurement**, select `temperature`, choose **Normal**, and set a mean of 180 and a standard deviation of 4. An **Outlier percentage** of 2 gives each value a 2% chance of receiving an outlier adjustment. With the formula `temperature * 0.1 + pressure * 0.3`, the thickness column inherits the effect of temperature outliers. To model a measurement fault confined to thickness, set the outlier ratio on thickness instead.

| Calculation | Expression |
|---|---|
| Total price | `quantity * unit_price` |
| End time | `add_seconds(start_time, duration)` |
| Yield | `100 - defect_rate` |
| Test email | `username + "@example.com"` |
| Inspection result | `"Pass" if defect_count < 5 else "Review"` |
| Replace a missing value | `coalesce(measurement, 0)` |

Functions include `abs`, `round`, `min`, `max`, `sqrt`, `add_seconds`, and `coalesce`. Ordinary arithmetic propagates nulls. Use exact column names. The engine resolves dependencies independently of the display order and reports circular references.

## Inspect the sample

The preview shows 100 rows by default, up to 1,000 or the requested row count, whichever is smaller. Use column headers to sort and filters to narrow the table. Choose **Statistics scope** to show statistics and charts for all sample rows or only filtered rows. The table count shows matching rows and total sampled rows. Standard deviation uses the population convention (ddof = 0). Box plot whiskers show the sample minimum and maximum. Category charts show the 30 most frequent values. A date or time column enables a time series. Two numeric columns enable a scatter plot.

## Export files

- CSV and TSV support UTF-8 with or without a byte order mark. XLSX supports 1,048,576 rows including the header and 16,384 columns. It preserves blank rows and columns. Text longer than 32,767 characters produces an error with the row and column. Use CSV or Parquet for longer text.
- CSV and TSV prefix spreadsheet formula-like strings with an apostrophe. XLSX writes strings as text and keeps negative numbers numeric.
- Date and datetime patterns use Python's strftime syntax. For example, `%Y/%m/%d` gives year/month/day. Parquet preserves typed dates and times.
- CSV, TSV, and XLSX accept a custom null representation. JSON and Parquet retain native nulls. JSON Lines writes one object per line.
- Decimal values are rounded to the configured precision. Parquet stores them as fixed-point decimals. Formula and distribution calculations use double-precision floating point.
- During generation, you can check row count, progress, elapsed time, and rows per second. The completed job retains its generated filename. Generate a new file after changing export settings. Cancel an active job or download and delete its completed file.

## AI Assistant and external clients

Open **AI Assistant** and describe the change you want. Review the before/after values and candidate sample, then apply the proposal. Export the reviewed schema from **Generate & Export**. Reopen the assistant to undo its latest change before making another edit. **Connect an MCP client** shows the current endpoint and a copyable Codex configuration. The server operator configures the model and integration token separately.

## Private workspace

Open **Private workspace** to browse departments and select a person for the export. With workspace storage enabled, choose **Save workspace** before closing the tab. Your saved settings load the next time you sign in.

## Text engine and export recovery

Choose **Edit settings → Text engine**. Employee uses `vector-v2`. It samples localized name components and job titles from Faker dictionaries, generates reserved email addresses and vectorizes random strings and departments. Name formatting, address identifiers, collision rates and dependent values can change. Pattern and unsupported providers retain their original algorithms. Old schemas without `text_engine` use `classic-v1`. Save a copy before switching, preview it and regenerate reference data. To reproduce older results, select classic-v1 with the original seed and library versions. Remove the field before opening a classic schema in an older release.

Keep the output volume and job ID to download a completed export after a restart within the retention period. Submit interrupted exports again. If space is insufficient, delete unneeded results or reduce the row count. Compressed files may need less space than the estimate.
