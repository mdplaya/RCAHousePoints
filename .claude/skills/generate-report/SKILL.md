---
name: generate-report
description: Generate an RCA House Points Excel report by scraping Student Points and Student Infractions from app.rcahousepoints.com. Merges both reports and calculates percentage.
argument-hint: <start-date MM-DD-YYYY> <end-date MM-DD-YYYY> [grade]
allowed-tools: Bash(bun:*)
---

# Generate RCA House Points Report

This skill automates logging into app.rcahousepoints.com, generating Student Points and Student Infractions reports, and producing a merged Excel spreadsheet.

## Arguments

- `$0` - **Start date** in MM-DD-YYYY format (required)
- `$1` - **End date** in MM-DD-YYYY format (required)
- `$2` - **Grade filter** (optional, defaults to `all`). Options: `all`, `Kindergarten`, `1st grade`, `2nd grade`, `3rd grade`, `4th grade`, `5th grade`

## Prerequisites

Before first run, ensure setup is complete:

1. A `.env` file must exist in the project root with `RCA_USERNAME` and `RCA_PASSWORD`
2. Dependencies must be installed (`bun install`)
3. Chromium must be installed (`bunx playwright install chromium`)

If any prerequisite is missing, run the setup script first:

```bash
bun run scripts/setup.ts
```

## Execution

Run the report generator from the project root directory. The grade argument defaults to "all" if not provided.

```bash
bun run src/index.ts --start "$0" --end "$1" --grade "${2:-all}"
```

## Output

The Excel report is saved to `output/report-{timestamp}.xlsx` with columns:

| Column | Description |
|--------|-------------|
| Time Period | The date range used |
| Student Identifier | Unique student ID |
| First Name | Student's first name |
| Last Name | Student's last name |
| Homeroom | Student's homeroom |
| House | House assignment |
| Grade | Grade level |
| Total Points | Points earned in the period |
| Percentage | `(Points - Infractions) / Points` |

After the script completes, tell the user the output file path and how many students were included.

## Troubleshooting

If the script fails:

1. Check `output/error-*.png` screenshots for visual state at failure
2. Run with `--headed` flag to watch the browser: `bun run src/index.ts --start "$0" --end "$1" --grade "${2:-all}" --headed`
3. Verify `.env` credentials are correct
4. Run `bun run scripts/auto-discover.ts` to check if the app's UI has changed
