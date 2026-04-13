# Lusha Scraper

Scrape contacts from any Lusha list into a clean CSV. Uses Playwright with assisted login — you handle the 2FA, the script handles everything else.

## Setup

```bash
git clone https://github.com/abbabiavati-bit/Lusha_Scraper.git
cd Lusha_Scraper
npm install
```

## Usage

```bash
node scrape.js "https://dashboard.lusha.com/lists/contacts/YOUR-LIST-ID"
```

1. A browser window opens — log in to Lusha and complete 2FA
2. The script detects login and scrapes all pages automatically
3. Output saved to `./output/all-contacts.csv`

### Options

| Flag | Description | Default |
|------|-------------|---------|
| `-o, --output-dir` | Output directory | `./output` |
| `-d, --delay` | Delay between pages (ms) | `5000` |
| `-m, --max-pages` | Maximum pages to scrape | `50` |
| `-s, --start-page` | Start from a specific page | `1` |
| `-c, --compare-csv` | Diff against an existing Lusha export | — |

### Find Contacts Lusha Could Not Enrich

Export what you can from Lusha, then run with `--compare-csv`:

```bash
node scrape.js "URL" -c "/path/to/lusha-export.csv"
```

This produces `./output/not-in-export.csv` with contacts missing from the export.

### Resume After a Freeze

Lusha may stop responding after 12-14 pages. Partial results are saved automatically. Resume with:

```bash
node scrape.js "URL" --start-page 14
```

## Output

- `all-contacts.csv` — First Name, Last Name, Job Title, Company, Industry, LinkedIn URL, Date Added
- `all-contacts.json` — Same data in JSON
- `not-in-export.csv` — Diff mode output
- `partial-raw.json` — Crash recovery file

## Requirements

- Node.js 18+
- Playwright (installed automatically via `npm install`)
- A Lusha account with access to the target list
