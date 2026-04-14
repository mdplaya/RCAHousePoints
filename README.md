# RCA House Points Report Generator

Automated browser tool that logs into [app.rcahousepoints.com](https://app.rcahousepoints.com), generates Student Points and Student Infractions reports, merges the data, and produces a formatted Excel spreadsheet.

## Prerequisites

- [Bun](https://bun.sh) v1.3+
- macOS, Linux, or Windows

## Setup

```bash
# Install dependencies
bun install

# Install Chromium for Playwright
bunx playwright install chromium

# Create your .env file
cp .env.example .env
```

Edit `.env` with your RCA credentials:

```
RCA_USERNAME=your_email@domain.com
RCA_PASSWORD=your_password
RCA_BASE_URL=https://app.rcahousepoints.com   # optional, this is the default
```

## Usage

```bash
# With CLI arguments
bun run src/index.ts --start 08-01-2025 --end 04-13-2026 --grade all

# Interactive mode (prompts for dates if not provided)
bun run src/index.ts

# Visible browser for debugging
bun run src/index.ts --start 08-01-2025 --end 04-13-2026 --headed

# Filter by specific grade
bun run src/index.ts --start 08-01-2025 --end 04-13-2026 --grade "3rd grade"

# Custom output path
bun run src/index.ts --start 08-01-2025 --end 04-13-2026 --output output/my-report.xlsx
```

### CLI Options

| Flag | Description | Default |
|------|-------------|---------|
| `--start` | Start date (MM-DD-YYYY) | Prompted interactively |
| `--end` | End date (MM-DD-YYYY) | Prompted interactively |
| `--grade` | Grade filter | `all` |
| `--output` | Output Excel file path | `output/report-{timestamp}.xlsx` |
| `--headed` | Run browser visibly | Headless |

### Available Grade Filters

- `all` (default)
- `Kindergarten`
- `1st grade`
- `2nd grade`
- `3rd grade`
- `4th grade`
- `5th grade`

## What It Does

1. Logs into the RCA House Points app as Staff
2. Navigates to Reports via the sidebar
3. Generates the **Student Points** report with your date range and grade filter
4. Scrapes all pages of data (handles pagination automatically)
5. Generates the **Student Infractions** report with the same filters
6. Scrapes all pages of infraction data
7. Merges both datasets by Student Identifier
8. Produces an Excel file with calculated Percentage column

### Excel Output Columns

| Column | Source |
|--------|--------|
| Time Period | Date range provided (e.g., `08-01-2025 to 04-13-2026`) |
| Student Identifier | From both reports |
| First Name | From points report |
| Last Name | From points report |
| Homeroom | From points report |
| House | From both reports |
| Grade | From both reports |
| Total Points | From points report |
| Percentage | Calculated: `(Total Points - Total Infractions) / Total Points` |

### Percentage Calculation

```
Percentage = (Student Points - Student Infractions) / Student Points
```

- Students with no infractions: 100%
- Students with 0 total points: 0%
- If infractions exceed points, percentage will be negative

## Running Tests

```bash
bun test
```

Tests cover:
- Data merge logic (matching, edge cases, zero division)
- Config/CLI argument parsing
- Date validation

## Project Structure

```
RCAHousePoints/
├── src/
│   ├── index.ts                 # CLI entry point and orchestration
│   ├── types.ts                 # TypeScript interfaces
│   ├── config.ts                # CLI argument parsing and interactive prompts
│   ├── browser/
│   │   ├── launch.ts            # Playwright browser factory
│   │   ├── login.ts             # Login flow (landing page → /auth/staff → credentials)
│   │   ├── navigate.ts          # Sidebar navigation to Reports
│   │   └── reports.ts           # Report generation, date picker, table scraping
│   ├── data/
│   │   └── merge.ts             # Merge points + infractions by Student Identifier
│   ├── output/
│   │   └── excel.ts             # ExcelJS workbook generation with styling
│   └── utils/
│       ├── retry.ts             # Configurable retry wrapper
│       └── screenshot.ts        # Error screenshot + HTML capture
├── scripts/
│   ├── discover.ts              # Interactive Playwright Inspector for DOM exploration
│   └── auto-discover.ts         # Automated discovery with screenshots and logging
├── tests/
│   ├── merge.test.ts            # 7 tests for data merge logic
│   └── config.test.ts           # 6 tests for config parsing
├── output/                      # Generated reports (gitignored)
├── package.json
├── tsconfig.json
├── .env.example
└── .gitignore
```

## Architecture

### Pipeline Flow

```
loadConfig() → launchBrowser() → login() → navigateToReports()
  → generateAndScrapeReport("student-points")
  → navigateToReports()
  → generateAndScrapeReport("student-infractions")
  → mergeReports()
  → generateExcel()
```

### Key Modules

**`src/config.ts`** - Parses CLI arguments and environment variables. If `--start` or `--end` are missing, prompts the user interactively via stdin. Validates date formats and ensures the output path stays within the project directory.

**`src/browser/login.ts`** - Handles the multi-step login flow: landing page → click Staff auth link (`/auth/staff`) → fill email + password → submit. Includes session expiry detection with `ensureLoggedIn()`.

**`src/browser/reports.ts`** - The most complex module. Handles:
- Report type selection via card links (`/admin/reports/student-points`, `/admin/reports/student-infractions`)
- Date filter: native `<select>` element with value `"dateRange"`, then calendar popover interaction
- Calendar navigation: month-by-month with verification, day selection handling overlapping months
- Grade filter: combobox button opening a dialog with grade options
- Table scraping with full pagination support (reads "Page X of Y", clicks "Go to next page")

**`src/data/merge.ts`** - Matches students across reports by Student Identifier (case-insensitive). Students in points but not infractions get 0 infractions. Warns about unmatched infraction records.

**`src/output/excel.ts`** - Generates a styled Excel workbook with blue header row, percentage formatting, number formatting, cell borders, auto-filter, and frozen header row.

### Report Column Mappings

The two reports use different column names. The scraping layer normalizes them:

**Student Points Report:**
```
Time period | Student Identifier | First Name | Last Name | Homeroom | House | Grade | Total Points
```

**Student Infractions Report:**
```
Time period | Identifier | Student Name | House | Grade | Total Infractions
```

The infractions mapping handles: `"Identifier"` → studentId, `"Student Name"` → split into firstName/lastName, `"Total Infractions"` → totalInfractions.

## Extending the Application

### Adding a New Report Type

1. Add the report type to `REPORT_HREFS` in `src/browser/reports.ts`:

```typescript
const REPORT_HREFS: Record<ReportType, string> = {
  "student-points": "/admin/reports/student-points",
  "student-infractions": "/admin/reports/student-infractions",
  "staff-points": "/admin/reports/staff-points",          // new
};
```

2. Update the `ReportType` union:

```typescript
type ReportType = "student-points" | "student-infractions" | "staff-points";
```

3. Add a data mapping function following the pattern of `mapPointsData` or `mapInfractionsData`. Map the column names that appear in the report table to your data structure.

4. Update `generateAndScrapeReport` to return the new data type.

### Adding New Filters

The reports page has additional filters beyond date and grade:

- **Filter by Category** - Combobox button with text "All Categories"
- **Filter by House** - Combobox button with text "All Houses"

To add support, follow the pattern in `setGradeFilter()`:

```typescript
async function setHouseFilter(page: Page, house: string): Promise<void> {
  if (house === "all") return;

  const houseCombobox = page.locator('button[role="combobox"]').filter({ hasText: /houses/i });
  await houseCombobox.click();
  await page.waitForTimeout(1000);

  const dialog = page.locator('[role="dialog"]:visible').last();
  await dialog.getByText(new RegExp(house, "i")).first().click();
  await page.waitForTimeout(500);
}
```

Then add a `--house` CLI argument in `src/config.ts` and call the filter in the report generation flow.

### Adding New Excel Columns

1. Add the field to `MergedStudentRecord` in `src/types.ts`
2. Populate it in `mergeReports()` in `src/data/merge.ts`
3. Add the column definition in `src/output/excel.ts`:

```typescript
sheet.columns = [
  // ... existing columns
  { header: "New Column", key: "newField", width: 15 },
];
```

### Changing the Output Format

The Excel generation is isolated in `src/output/excel.ts`. To add CSV output:

```typescript
export async function generateCSV(records: MergedStudentRecord[], outputPath: string): Promise<string> {
  const headers = ["Time Period", "Student Identifier", /* ... */];
  const rows = records.map(r => [r.timePeriod, r.studentId, /* ... */]);
  const csv = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
  await Bun.write(outputPath, csv);
  return outputPath;
}
```

### Handling UI Changes

If the RCA House Points app updates its UI, selectors may break. Use the discovery scripts to inspect the new DOM:

```bash
# Interactive - opens Playwright Inspector for manual exploration
bun run scripts/discover.ts

# Automated - logs all elements and saves screenshots to output/discovery/
bun run scripts/auto-discover.ts
```

Key selectors that may need updating are in `src/browser/`:

| File | Selector | Purpose |
|------|----------|---------|
| `login.ts` | `a[href="/auth/staff"]` | Staff login link |
| `login.ts` | `input[name="email"]` | Email field |
| `login.ts` | `button[type="submit"]` | Login button |
| `navigate.ts` | `a[href="/admin/reports"]` | Reports sidebar link |
| `reports.ts` | `a[href="/admin/reports/student-points"]` | Points report card |
| `reports.ts` | `a[href="/admin/reports/student-infractions"]` | Infractions report card |
| `reports.ts` | `select` (value `dateRange`) | Date filter dropdown |
| `reports.ts` | `button[name="day"]` | Calendar day buttons |
| `reports.ts` | `button[role="combobox"]` | Grade filter dropdown |

### Error Debugging

When the automation fails, it captures diagnostics:

- **Screenshots**: `output/error-{label}-{timestamp}.png`
- **HTML dumps**: `output/error-{label}-{timestamp}.html`

Run with `--headed` to watch the browser in real time:

```bash
bun run src/index.ts --start 08-01-2025 --end 04-13-2026 --headed
```

### Adding Automated Scheduling

To run reports on a schedule, use cron or a similar scheduler:

```bash
# Example: run every Monday at 8am for the previous week
0 8 * * 1 cd /path/to/RCAHousePoints && bun run src/index.ts --start $(date -v-7d +%m-%d-%Y) --end $(date +%m-%d-%Y)
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `RCA_USERNAME` | Yes | RCA login email |
| `RCA_PASSWORD` | Yes | RCA login password |
| `RCA_BASE_URL` | No | App URL (default: `https://app.rcahousepoints.com`) |

## Claude Code Skill

A `/generate-report` slash command is included for use in the Claude Code chat GUI.

### Invoking the Skill

```
/generate-report 08-01-2025 04-13-2026 all
/generate-report 08-01-2025 04-13-2026 "3rd grade"
/generate-report 01-15-2026 03-30-2026
```

Arguments:
1. **Start date** (MM-DD-YYYY) - required
2. **End date** (MM-DD-YYYY) - required
3. **Grade** - optional, defaults to `all`

The skill is defined at `.claude/skills/generate-report/SKILL.md` and travels with the repo.

## Moving to Another Computer

Everything needed is in the git repository. On a new machine:

```bash
# 1. Clone the repo
git clone <repo-url>
cd RCAHousePoints

# 2. Run the setup script (installs Bun deps, Chromium, creates .env)
bun run scripts/setup.ts

# 3. Edit .env with your RCA credentials
nano .env

# 4. You're ready - run via CLI or the Claude Code skill
bun run src/index.ts --start 08-01-2025 --end 04-13-2026
# or in Claude Code:
# /generate-report 08-01-2025 04-13-2026
```

The setup script handles:
- Installing npm dependencies via `bun install`
- Installing Chromium for Playwright
- Creating `.env` from the template
- Validating the environment

## Security Notes

- Credentials are stored in `.env` (gitignored) and never logged to console
- Output path is validated to prevent path traversal
- Error screenshots may contain student PII - the `output/` directory is gitignored
- No secrets are hardcoded in source files
