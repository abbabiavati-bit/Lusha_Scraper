const fs = require('fs');
const { writeIncrementalSave } = require('./csv-writer');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Extract raw contact data from the current Lusha list page.
 *
 * Lusha table cell layout (as of April 2026):
 *   td[0]  — empty / row handle
 *   td[1]  — "Select row" checkbox
 *   td[2]  — Name + Job Title (merged text, e.g. "Jay Dos Santos Trust Officer")
 *   td[3]  — "Manage" button
 *   td[4]  — Availability status ("Unavailable details" / "Available details")
 *   td[5]  — LinkedIn icon link
 *   td[6]  — Company + Industry (e.g. "Praxis Business Services, Business Consulting & Services")
 *   td[7]  — Date added (e.g. "Apr 13, 2026")
 *   td[8+] — other / empty
 *
 * If the layout changes, the semantic fallback identifies cells by content patterns.
 */
async function extractPageContacts(page) {
  return page.evaluate(() => {
    const contacts = [];
    const rows = document.querySelectorAll('tr');

    rows.forEach((row) => {
      const cells = row.querySelectorAll('td');
      if (cells.length < 6) return;

      // Build a dump of every cell for semantic fallback.
      const cellData = [];
      for (let i = 0; i < cells.length; i++) {
        const text = cells[i].innerText.replace(/\s+/g, ' ').trim();
        const liEl = cells[i].querySelector('a[href*="linkedin.com/in/"]');
        cellData.push({
          index: i,
          text,
          linkedin: liEl ? liEl.href : '',
        });
      }

      // --- Primary extraction (hardcoded indices) ---
      let nameTitle = (cellData[2] || {}).text || '';
      let companyIndustry = (cellData[6] || {}).text || '';
      let linkedin = '';
      let dateAdded = '';

      // LinkedIn from td[5].
      for (const c of cellData) {
        if (c.linkedin) {
          linkedin = c.linkedin;
          break;
        }
      }

      // Date from td[7].
      const dateCell = (cellData[7] || {}).text || '';
      if (/[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4}/.test(dateCell)) {
        dateAdded = dateCell;
      }

      // --- Validation: if td[2] looks wrong, fall back to semantic detection ---
      const SKIP = ['', 'select row', 'manage', 'unavailable details', 'available details'];
      if (SKIP.includes(nameTitle.toLowerCase()) || nameTitle.length < 4) {
        nameTitle = '';
        companyIndustry = '';
        dateAdded = '';

        for (const c of cellData) {
          const lower = c.text.toLowerCase();
          if (SKIP.includes(lower) || !c.text) continue;
          if (c.linkedin) continue;

          // Date cell.
          if (/^[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4}$/.test(c.text)) {
            dateAdded = c.text;
            continue;
          }

          // Company cell: contains industry keyword after a comma.
          if (
            /,\s*(Financial Services|Business Consulting|Law Firms|Legal Services|Insurance|Banking|Technology)/i.test(
              c.text
            )
          ) {
            companyIndustry = c.text;
            continue;
          }

          // Name+Title cell: longest remaining text.
          if (c.text.length > 5 && !nameTitle) {
            nameTitle = c.text;
          }
        }
      }

      if (nameTitle && linkedin) {
        contacts.push({ nameTitle, companyIndustry, linkedin, dateAdded });
      }
    });

    return contacts;
  });
}

/**
 * Scrape all pages of a Lusha list. Saves incrementally after each page.
 */
async function scrapeAllPages(page, listUrl, options = {}) {
  const {
    delay = 5000,
    maxPages = 50,
    startPage = 1,
    outputDir = './output',
  } = options;

  fs.mkdirSync(outputDir, { recursive: true });

  // Load page 1 (or startPage) and detect total pages.
  console.log(`Loading page ${startPage}...`);
  await page.goto(`${listUrl}?page=${startPage}`, {
    waitUntil: 'domcontentloaded',
    timeout: 30000,
  });
  await sleep(delay);

  const totalPages = await page
    .evaluate(() => {
      const m = document.body.innerText.match(/Page\s+\d+\s+of\s+(\d+)/i);
      return m ? parseInt(m[1]) : null;
    })
    .catch(() => null);

  const lastPage = totalPages
    ? Math.min(totalPages, maxPages || totalPages)
    : maxPages || 50;

  console.log(
    `Pages detected: ${totalPages || 'unknown'}. Scraping pages ${startPage} to ${lastPage}.\n`
  );

  const allContacts = [];

  for (let p = startPage; p <= lastPage; p++) {
    // Progressive delay increase after page 12 to avoid blocking.
    const pageDelay = p > 12 ? delay + (p - 12) * 1000 : delay;

    if (p > startPage) {
      let navigated = false;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await page.goto(`${listUrl}?page=${p}`, {
            waitUntil: 'domcontentloaded',
            timeout: 30000,
          });
          navigated = true;
          break;
        } catch {
          console.log(
            `  Page ${p}: navigation timeout (attempt ${attempt + 1}). Retrying in 10s...`
          );
          await sleep(10000);
        }
      }

      if (!navigated) {
        console.log(`  Page ${p}: could not load. Saving partial results.\n`);
        break;
      }

      await sleep(pageDelay);
    }

    // Wait for table rows.
    await page
      .waitForSelector('tr td', { timeout: 15000 })
      .catch(() => {});
    await sleep(1500);

    const contacts = await extractPageContacts(page).catch(() => []);

    if (contacts.length === 0) {
      console.log(`  Page ${p}: empty — stopping.\n`);
      break;
    }

    allContacts.push(...contacts);
    console.log(`  Page ${p}: ${contacts.length} contacts (total: ${allContacts.length})`);

    // Incremental save after every page.
    writeIncrementalSave(allContacts, outputDir);
  }

  return allContacts;
}

module.exports = { scrapeAllPages, extractPageContacts };
