const { chromium } = require('playwright');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Launch a Chromium browser and wait for the user to complete Lusha login
 * (including 2FA). Returns { browser, context, page } once authenticated.
 */
async function launchAndLogin(options = {}) {
  const { headless = false, slowMo = 30, loginTimeoutMs = 5 * 60 * 1000 } = options;

  const browser = await chromium.launch({ headless, slowMo });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  // Navigate to Lusha login.
  await page.goto('https://dashboard.lusha.com/login', {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });

  // Check if we are already logged in (e.g. via saved session).
  const alreadyLoggedIn = await isLoggedIn(page);
  if (alreadyLoggedIn) {
    console.log('Already logged in.\n');
    return { browser, context, page };
  }

  console.log('');
  console.log('  ┌─────────────────────────────────────────────┐');
  console.log('  │  Log in to Lusha in the browser window.      │');
  console.log('  │  Complete the 2FA verification if prompted.  │');
  console.log('  │  The script will continue automatically.     │');
  console.log('  └─────────────────────────────────────────────┘');
  console.log('');

  const deadline = Date.now() + loginTimeoutMs;
  while (Date.now() < deadline) {
    await sleep(3000);
    if (await isLoggedIn(page)) {
      console.log('Login successful.\n');
      return { browser, context, page };
    }
  }

  await browser.close();
  throw new Error('Login timed out. Please try again.');
}

/**
 * Detect whether the user has completed login (past the 2FA screen).
 */
async function isLoggedIn(page) {
  try {
    const url = page.url();
    if (
      url.includes('dashboard.lusha.com') &&
      !url.includes('login') &&
      !url.includes('verify')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

module.exports = { launchAndLogin };
