# Lusha List Scraper

A Playwright-based CLI tool that scrapes contacts from Lusha lists. Login is assisted — the user completes login and 2FA in the browser, then the script takes over.

## Quick Start

```bash
npm install
node scrape.js "https://dashboard.lusha.com/lists/contacts/YOUR-LIST-ID"
```

## What Happens

1. A browser window opens to the Lusha login page
2. The user logs in with their email, password, and 2FA code (sent to their email)
3. Once logged in, the script automatically navigates to the list and scrapes all pages
4. Clean CSV output is saved to `./output/all-contacts.csv`

## Usage

```
node scrape.js <list-url> [options]

Options:
  -o, --output-dir <dir>      Output directory (default: ./output)
  -d, --delay <ms>            Delay between pages in ms (default: 5000)
  -m, --max-pages <n>         Maximum pages to scrape (default: 50)
  -s, --start-page <n>        Start from a specific page (default: 1)
  -c, --compare-csv <path>    Diff against a Lusha export CSV
```

## Diff Mode

To find contacts Lusha could not enrich (no email/phone found), first export what you can from Lusha, then:

```bash
node scrape.js "https://dashboard.lusha.com/lists/contacts/abc123" -c "/path/to/lusha-export.csv"
```

This produces `./output/not-in-export.csv` — contacts in the list but missing from the export.

## If the Browser Freezes

Lusha may block after 12-14 pages. If the browser stops responding:

1. Wait 30 seconds to see if it recovers
2. If not, press Ctrl+C — partial results are saved in `./output/partial-raw.json`
3. Resume from where you left off:

```bash
node scrape.js "https://dashboard.lusha.com/lists/contacts/abc123" --start-page 14
```

To reduce the risk of blocking, increase the delay:

```bash
node scrape.js "https://dashboard.lusha.com/lists/contacts/abc123" --delay 8000
```

## Output Files

| File | Description |
|------|-------------|
| `all-contacts.csv` | All scraped contacts with First Name, Last Name, Job Title, Company, Industry, LinkedIn URL, Date Added |
| `all-contacts.json` | Same data in JSON format |
| `not-in-export.csv` | Contacts not found in the comparison CSV (diff mode only) |
| `partial-raw.json` | Incremental save updated after each page (for crash recovery) |

## Architecture

```
scrape.js           — CLI entry point and orchestrator
lib/
  browser.js        — Playwright browser launch and assisted login
  scraper.js        — Page navigation, cell extraction, pagination
  parser.js         — Name/title splitting, company/industry cleaning
  csv-writer.js     — CSV output, incremental saves, diff logic
```

## Lusha DOM Structure (as of April 2026)

Each table row has these cells:

| Cell | Content |
|------|---------|
| td[0] | Empty |
| td[1] | Checkbox ("Select row") |
| td[2] | Name + Job Title (merged) |
| td[3] | "Manage" button |
| td[4] | Availability status |
| td[5] | LinkedIn link |
| td[6] | Company + Industry (merged) |
| td[7] | Date added |

The scraper uses these hardcoded indices with a semantic fallback if the layout changes.

## Known Limitations

- Login requires manual 2FA — cannot be fully automated
- Lusha may block/freeze after page 12-14 on large lists
- Names and titles are merged in a single cell — splitting uses keyword matching which may occasionally misparse unusual titles
- 25 contacts per page is Lusha's fixed page size
