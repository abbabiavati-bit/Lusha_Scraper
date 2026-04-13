/**
 * Name/title splitting and company cleaning for Lusha contact data.
 *
 * Lusha merges the contact name and job title into a single table cell
 * (e.g. "Jay Dos Santos Trust Officer") and merges the company name
 * with an industry label (e.g. "Praxis Business Services, Business
 * Consulting & Services"). This module separates them.
 */

// Words that signal the start of a job title.
// Scan left-to-right starting at index 1 (so at least one word is always
// treated as the name). The first match marks the boundary.
const TITLE_STARTERS = new Set([
  'Trust',
  'Senior',
  'Associate',
  'Assistant',
  'Director',
  'Manager',
  'Client',
  'Officer',
  'Head',
  'Portfolio',
  'Private',
  'Wealth',
  'Executive',
  'Vice',
  'General',
  'Commercial',
  'Group',
  'Regional',
  'Trainee',
  'Investor',
  'Board',
  'Business',
  'Fund',
  'Compliance',
  'Money',
  'Fiduciary',
  'Relationship',
  'Operations',
  'Chief',
  'Principal',
  'Lead',
  'Analyst',
  'Consultant',
  'Advisor',
  'Solicitor',
  'Paralegal',
  'Accountant',
  'Administrator',
  'Coordinator',
  'Specialist',
  'Deputy',
]);

// Post-nominal qualifications to strip from names.
const QUALIFICATIONS = new Set([
  'tep', 'fcca', 'acca', 'aca', 'fca', 'cta', 'hons', 'ma', 'msc',
  'mba', 'llb', 'dip', 'iod', 'ces', 'acib', 'advdip', 'acc', 'bus',
  'ba', 'bsc', 'phd', 'acg', 'mcit', 'acma', 'ctfa', 'adit', 'cfp',
  'cfa', 'frsa', 'fiod', 'acibs', 'step',
]);

/**
 * Split a merged "Name Title" string into { firstName, lastName, title }.
 */
function parseNameTitle(rawText) {
  if (!rawText) return { firstName: '', lastName: '', title: '' };

  const words = rawText.trim().split(/\s+/);

  // Find where the title starts (skip index 0 — always part of the name).
  let titleStart = words.length;
  for (let i = 1; i < words.length; i++) {
    if (TITLE_STARTERS.has(words[i])) {
      titleStart = i;
      break;
    }
  }

  let nameParts = words.slice(0, titleStart);
  const title = words.slice(titleStart).join(' ');

  // Strip trailing qualifications from the name.
  while (
    nameParts.length > 1 &&
    QUALIFICATIONS.has(nameParts[nameParts.length - 1].toLowerCase())
  ) {
    nameParts.pop();
  }

  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  return { firstName, lastName, title };
}

/**
 * Split a merged "Company Industry1, Industry2" string.
 *
 * Lusha appends a sector keyword and comma-separated industry label to the
 * company name (e.g. "Suntera Global Finance, Financial Services"). We split
 * on the last comma that precedes common industry phrases.
 */
const INDUSTRY_SUFFIXES = [
  'Financial Services',
  'Business Consulting & Services',
  'Business Services',
  'Legal Services',
  'Law Firms & Legal Services',
  'Banking',
  'Insurance',
  'Investment Management',
  'Accounting',
  'Real Estate',
  'Technology',
  'IT Services and IT Consulting',
];

function parseCompany(rawText) {
  if (!rawText) return { company: '', industry: '' };
  const text = rawText.trim();

  for (const suffix of INDUSTRY_SUFFIXES) {
    if (text.endsWith(suffix)) {
      let company = text.slice(0, -(suffix.length)).trim();
      // Remove the trailing comma and any sector word left over.
      company = company.replace(/,\s*$/, '').trim();
      // Remove trailing sector word (e.g. "Finance" in "Suntera Global Finance").
      company = company
        .replace(/\s+(?:Finance|Business Services|Legal|Law Firms? &?)$/i, '')
        .trim();
      return { company, industry: suffix };
    }
  }

  return { company: text, industry: '' };
}

/**
 * Parse an array of raw row objects (from the scraper) into clean contacts.
 *
 * Each raw row has: { nameTitle, companyIndustry, linkedin, dateAdded }
 */
function parseContacts(rawRows) {
  return rawRows.map((row) => {
    const { firstName, lastName, title } = parseNameTitle(row.nameTitle);
    const { company, industry } = parseCompany(row.companyIndustry);
    return {
      firstName,
      lastName,
      title,
      company,
      industry,
      linkedin: row.linkedin || '',
      dateAdded: row.dateAdded || '',
    };
  });
}

module.exports = { parseNameTitle, parseCompany, parseContacts };
