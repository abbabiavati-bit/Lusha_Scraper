const fs = require('fs');
const path = require('path');

function esc(s) {
  return '"' + (s || '').replace(/"/g, '""') + '"';
}

/**
 * Simple CSV parser that handles quoted fields and multi-line values.
 */
function parseCSV(text) {
  const lines = text.split('\n');
  const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim());
  const rows = [];
  let i = 1;
  while (i < lines.length) {
    let line = lines[i];
    while ((line.match(/"/g) || []).length % 2 !== 0 && i + 1 < lines.length) {
      i++;
      line += '\n' + lines[i];
    }
    i++;
    if (!line.trim()) continue;
    const fields = [];
    let field = '';
    let inQuotes = false;
    for (let j = 0; j < line.length; j++) {
      const ch = line[j];
      if (ch === '"') {
        if (inQuotes && line[j + 1] === '"') {
          field += '"';
          j++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        fields.push(field.trim());
        field = '';
      } else {
        field += ch;
      }
    }
    fields.push(field.trim());
    const obj = {};
    headers.forEach((h, idx) => (obj[h] = fields[idx] || ''));
    rows.push(obj);
  }
  return rows;
}

/**
 * Write parsed contacts to a CSV file.
 */
function writeCSV(contacts, filePath) {
  const headers = [
    'First Name',
    'Last Name',
    'Job Title',
    'Company',
    'Industry',
    'LinkedIn URL',
    'Date Added',
  ];
  const lines = [headers.join(',')];
  for (const c of contacts) {
    lines.push(
      [
        esc(c.firstName),
        esc(c.lastName),
        esc(c.title),
        esc(c.company),
        esc(c.industry),
        esc(c.linkedin),
        esc(c.dateAdded),
      ].join(',')
    );
  }
  fs.writeFileSync(filePath, lines.join('\n'));
  return filePath;
}

/**
 * Save raw scrape data incrementally (called after each page).
 */
function writeIncrementalSave(rawData, outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(
    path.join(outputDir, 'partial-raw.json'),
    JSON.stringify(rawData, null, 2)
  );
}

/**
 * Compare scraped contacts against an existing Lusha export CSV.
 * Returns { inExport, notInExport, exportedCount }.
 */
function diffWithExport(contacts, exportCsvPath) {
  const exportText = fs.readFileSync(exportCsvPath, 'utf8');
  const exported = parseCSV(exportText);

  const exportedNames = new Set();
  for (const row of exported) {
    const first = (row['First Name'] || '').trim().toLowerCase();
    const last = (row['Last Name'] || '').trim().toLowerCase();
    if (first || last) exportedNames.add(`${first}|${last}`);
  }

  const inExport = [];
  const notInExport = [];

  for (const c of contacts) {
    const key = `${c.firstName.toLowerCase()}|${c.lastName.toLowerCase()}`;
    if (exportedNames.has(key)) {
      inExport.push(c);
    } else {
      notInExport.push(c);
    }
  }

  return { inExport, notInExport, exportedCount: exportedNames.size };
}

module.exports = { writeCSV, writeIncrementalSave, diffWithExport, parseCSV };
