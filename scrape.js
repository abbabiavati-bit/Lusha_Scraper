#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { launchAndLogin } = require('./lib/browser');
const { scrapeAllPages } = require('./lib/scraper');
const { parseContacts } = require('./lib/parser');
const { writeCSV, diffWithExport } = require('./lib/csv-writer');

// ---------------------------------------------------------------------------
// CLI argument parsing (no external dependencies)
// ---------------------------------------------------------------------------

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    listUrl: null,
    outputDir: './output',
    delay: 5000,
    maxPages: 50,
    startPage: 1,
    compareCsv: null,
  };

  const positional = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--output-dir':
      case '-o':
        opts.outputDir = args[++i];
        break;
      case '--delay':
      case '-d':
        opts.delay = parseInt(args[++i], 10);
        break;
      case '--max-pages':
      case '-m':
        opts.maxPages = parseInt(args[++i], 10);
        break;
      case '--start-page':
      case '-s':
        opts.startPage = parseInt(args[++i], 10);
        break;
      case '--compare-csv':
      case '-c':
        opts.compareCsv = args[++i];
        break;
      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
        break;
      default:
        if (!arg.startsWith('-')) positional.push(arg);
        break;
    }
  }

  opts.listUrl = positional[0] || null;
  return opts;
}

function printHelp() {
  console.log(`
Lusha List Scraper
==================

Usage:
  node scrape.js <list-url> [options]

Arguments:
  list-url                    Full Lusha list URL
                              e.g. https://dashboard.lusha.com/lists/contacts/abc123

Options:
  -o, --output-dir <dir>      Output directory (default: ./output)
  -d, --delay <ms>            Delay between pages in ms (default: 5000)
  -m, --max-pages <n>         Maximum pages to scrape (default: 50)
  -s, --start-page <n>        Page to start from, useful for resuming (default: 1)
  -c, --compare-csv <path>    Path to a Lusha export CSV to diff against
  -h, --help                  Show this help message

Examples:
  node scrape.js "https://dashboard.lusha.com/lists/contacts/abc123"
  node scrape.js "https://dashboard.lusha.com/lists/contacts/abc123" -d 8000
  node scrape.js "https://dashboard.lusha.com/lists/contacts/abc123" -c export.csv
  node scrape.js "https://dashboard.lusha.com/lists/contacts/abc123" -s 14
`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const opts = parseArgs();

  if (!opts.listUrl) {
    console.error('Error: Please provide a Lusha list URL.\n');
    printHelp();
    process.exit(1);
  }

  // Validate URL format.
  if (!opts.listUrl.includes('dashboard.lusha.com/lists/contacts/')) {
    console.error('Error: URL must be a Lusha list URL.');
    console.error('       Expected format: https://dashboard.lusha.com/lists/contacts/<list-id>\n');
    process.exit(1);
  }

  // Strip any query params from the list URL (we add our own ?page=N).
  const listUrl = opts.listUrl.split('?')[0];

  // Validate compare CSV exists.
  if (opts.compareCsv && !fs.existsSync(opts.compareCsv)) {
    console.error(`Error: Compare CSV not found: ${opts.compareCsv}\n`);
    process.exit(1);
  }

  fs.mkdirSync(opts.outputDir, { recursive: true });

  console.log('Lusha List Scraper');
  console.log('==================');
  console.log(`  List:       ${listUrl}`);
  console.log(`  Output:     ${path.resolve(opts.outputDir)}`);
  console.log(`  Delay:      ${opts.delay}ms`);
  console.log(`  Max pages:  ${opts.maxPages}`);
  console.log(`  Start page: ${opts.startPage}`);
  if (opts.compareCsv) {
    console.log(`  Compare:    ${opts.compareCsv}`);
  }
  console.log('');

  // 1. Launch browser and wait for login.
  const { browser, page } = await launchAndLogin();

  try {
    // 2. Scrape all pages.
    const rawContacts = await scrapeAllPages(page, listUrl, {
      delay: opts.delay,
      maxPages: opts.maxPages,
      startPage: opts.startPage,
      outputDir: opts.outputDir,
    });

    // 3. Parse raw data into clean contacts.
    const contacts = parseContacts(rawContacts);

    // 4. Deduplicate by LinkedIn URL.
    const seen = new Set();
    const unique = contacts.filter((c) => {
      if (!c.linkedin) return false;
      const slug = c.linkedin.toLowerCase();
      if (seen.has(slug)) return false;
      seen.add(slug);
      return true;
    });

    console.log(`\nTotal scraped:  ${rawContacts.length}`);
    console.log(`Unique contacts: ${unique.length}`);

    // 5. Write all contacts CSV.
    const allCsvPath = writeCSV(unique, path.join(opts.outputDir, 'all-contacts.csv'));
    console.log(`\nSaved: ${allCsvPath}`);

    // Save JSON as well.
    fs.writeFileSync(
      path.join(opts.outputDir, 'all-contacts.json'),
      JSON.stringify(unique, null, 2)
    );

    // 6. Diff mode.
    if (opts.compareCsv) {
      const { inExport, notInExport, exportedCount } = diffWithExport(
        unique,
        opts.compareCsv
      );
      console.log(`\nCompare CSV:     ${exportedCount} contacts`);
      console.log(`In export:       ${inExport.length}`);
      console.log(`Not in export:   ${notInExport.length}`);

      if (notInExport.length > 0) {
        const diffPath = writeCSV(
          notInExport,
          path.join(opts.outputDir, 'not-in-export.csv')
        );
        console.log(`Saved: ${diffPath}`);
      }
    }

    // 7. Summary.
    console.log('\nDone!');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(`\nError: ${err.message}`);
  process.exit(1);
});
