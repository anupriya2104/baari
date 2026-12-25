import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const unique = () => Math.random().toString(36).slice(2, 7);
const newPage = async (browser, options) => (await browser.newContext(options)).newPage();

/** Registers a new clinic with one doctor and an open line. Returns its desk page and public address. */
async function openClinic(browser, options) {
  const desk = await newPage(browser, options);
  await desk.goto('/add-clinic');
  await desk.getByLabel('Clinic name').fill(`Test Clinic ${unique()}`);
  await desk.getByLabel('Address').fill('5 Hill Road');
  await desk.getByLabel('Area').fill('Aluva');
  await desk.getByLabel('City').fill('Kochi');
  await desk.getByLabel('Clinic phone').fill('0484 000 0000');
  await desk.getByLabel('Your email').fill(`${unique()}@test.example`);
  await desk.getByLabel('Password').fill('long-enough');
  await desk.getByRole('button', { name: 'Add clinic' }).click();
  await desk.getByRole('button', { name: 'Add a doctor' }).click();
  await desk.getByLabel('Doctor’s name').fill('Dr. Tara Sen');
  await desk.getByLabel('Speciality').fill('Family doctor');
  await desk.getByLabel('Usually starts at').fill('00:00'); // so the tests pass at any time of day
  await desk.getByRole('button', { name: 'Add doctor', exact: true }).click();
  await expect(desk.getByText('Family doctor, room 1')).toBeVisible();
  const address = await desk.getByRole('link', { name: 'See your clinic’s page' }).getAttribute('href');
  await desk.getByRole('link', { name: 'The line' }).click();
  await desk.getByRole('button', { name: 'Open today’s line' }).click();
  await expect(desk.getByRole('heading', { name: 'Nobody inside' })).toBeVisible();
  return { desk, address };
}

const people = (count) => (count === 1 ? /1\s*person before you/ : new RegExp(`${count}\\s*people before you`));

async function takeToken(browser, options, address, name, travel = 'I’m here') {
  const page = await newPage(browser, options);
  await page.goto(address);
  await page.getByRole('button', { name: /Take a token/ }).first().click();
  await page.getByLabel('Patient’s name').fill(name);
  await page.getByLabel('Mobile number').fill(`9${Math.floor(Math.random() * 1e9)}`.padEnd(10, '0'));
  await page.getByText(travel, { exact: true }).click();
  await page.getByRole('button', { name: 'Get my token' }).click();
  await expect(page.locator('.ring')).toBeVisible();
  return page;
}

test('a morning at the clinic: patients at home, the desk, and the waiting room screen', async ({ browser, contextOptions }) => {
  const { desk, address } = await openClinic(browser, contextOptions);
  const screen = await newPage(browser, contextOptions);
  await screen.goto(`${address}/screen`);
  await expect(screen.getByText('Dr. Tara Sen')).toBeVisible();

  const asha = await takeToken(browser, contextOptions, address, 'Asha');
  const bala = await takeToken(browser, contextOptions, address, 'Bala', '30 min');
  const chitra = await takeToken(browser, contextOptions, address, 'Chitra', '10 min');
  await expect(asha.getByRole('heading', { name: 'You’re next' })).toBeVisible();
  await expect(chitra.locator('.ring')).toHaveText(people(2));
  await expect(desk.getByRole('heading', { name: '3 waiting' })).toBeVisible();

  await test.step('calling Asha changes every screen without a refresh', async () => {
    await desk.getByRole('button', { name: /Call next/ }).click();
    await expect(asha.getByRole('heading', { name: 'Go in now' })).toBeVisible();
    await expect(bala.getByRole('heading', { name: 'You’re next' })).toBeVisible();
    await expect(chitra.locator('.ring')).toHaveText(people(1));
    await expect(screen.locator('.panel-flash .panel-number b')).toHaveText('1');
    await expect(screen.locator('body')).not.toContainText('Asha');
  });

  await test.step('Bala is late and lets Chitra go first', async () => {
    await bala.getByRole('button', { name: /Running late/ }).click();
    await bala.getByRole('dialog').getByRole('button', { name: 'Let 1 person go first' }).click();
    await expect(chitra.getByRole('heading', { name: 'You’re next' })).toBeVisible();
    await chitra.getByRole('button', { name: 'I’ve reached the clinic' }).click();
    await expect(desk.locator('.patient', { hasText: 'Chitra' }).getByText('Here')).toBeVisible();
  });

  await test.step('Chitra misses her call, then rejoins', async () => {
    await desk.getByRole('button', { name: /Call next/ }).click();
    await expect(asha.getByRole('heading', { name: 'Visit finished' })).toBeVisible();
    await expect(chitra.getByRole('heading', { name: 'Go in now' })).toBeVisible();
    await desk.getByRole('button', { name: 'Chitra didn’t come' }).click();
    // Bala said he is 30 minutes away, so the desk is asked first.
    await expect(desk.getByRole('heading', { name: 'Bala isn’t here yet' })).toBeVisible();
    await desk.getByRole('button', { name: 'Call Bala anyway' }).click();
    await expect(bala.getByRole('heading', { name: 'Go in now' })).toBeVisible();
    await expect(chitra.getByRole('heading', { name: 'You were called' })).toBeVisible();
    await chitra.getByRole('button', { name: 'I’m here now' }).click();
    await expect(chitra.getByRole('heading', { name: 'You’re next' })).toBeVisible();
  });

  await test.step('a break, then closing the day', async () => {
    await desk.getByRole('button', { name: 'Take a break' }).click();
    await desk.getByRole('button', { name: '20 minutes' }).click();
    await expect(chitra.getByText('on a break until')).toBeVisible();
    await desk.getByRole('button', { name: 'End the break' }).click();
    await expect(chitra.getByText('on a break until')).toHaveCount(0);
    await desk.getByRole('button', { name: 'Close for today' }).click();
    await desk.getByRole('button', { name: 'Close the line', exact: true }).click();
    await expect(chitra.getByRole('heading', { name: 'The line has closed' })).toBeVisible();
    await expect(desk.getByText(/Finished for today. 2 seen/)).toBeVisible();
  });
});

test('someone without a phone gets a token at the desk, and mistakes can be undone', async ({ browser, contextOptions }) => {
  const { desk } = await openClinic(browser, contextOptions);
  for (const name of ['Grandfather', 'Neighbour']) {
    await desk.getByRole('button', { name: 'Add a patient' }).click();
    await desk.getByLabel('Name').fill(name);
    await desk.getByRole('button', { name: 'Give a token' }).click();
    await expect(desk.locator('.patient', { hasText: name })).toBeVisible();
  }
  await desk.getByRole('button', { name: 'Put first: Neighbour' }).click();
  await expect(desk.locator('.patient').first()).toContainText('Neighbour');
  await desk.getByRole('button', { name: 'Undo' }).click();
  await expect(desk.locator('.patient').first()).toContainText('Grandfather');
  await desk.getByRole('button', { name: 'Put first: Neighbour' }).click();
  await expect(desk.locator('.patient').first()).toContainText('Neighbour');
  await desk.getByRole('button', { name: 'Remove: Neighbour' }).click();
  await expect(desk.locator('.patient')).toHaveCount(1);
  await desk.getByText('Left the line').click();
  await desk.getByRole('button', { name: 'Put first in line' }).click();
  await expect(desk.locator('.patient').first()).toContainText('Neighbour');

  await desk.getByRole('button', { name: /Call next/ }).click();
  await desk.getByRole('button', { name: 'Neighbour didn’t come' }).click();
  await expect(desk.getByRole('heading', { name: 'Grandfather' })).toBeVisible();
  await desk.getByRole('button', { name: 'Undo' }).click();
  await expect(desk.getByRole('heading', { name: 'Neighbour' })).toBeVisible();
  await expect(desk.locator('.patient').first()).toContainText('Grandfather');
});

test('called too soon: the patient asks for more time from the full-screen page', async ({ browser, contextOptions }) => {
  const { desk, address } = await openClinic(browser, contextOptions);
  const asha = await takeToken(browser, contextOptions, address, 'Asha');
  const bala = await takeToken(browser, contextOptions, address, 'Bala');
  await expect(asha.getByText('for Asha')).toBeVisible();
  await desk.getByRole('button', { name: /Call next/ }).click();
  await asha.getByRole('button', { name: 'I need more time' }).click();
  await asha.getByRole('button', { name: 'Let two go first' }).click();
  await expect(asha.locator('.ring')).toHaveText(people(1));
  await expect(desk.getByRole('heading', { name: 'Nobody inside' })).toBeVisible();
  await desk.getByRole('button', { name: /Call next/ }).click();
  await expect(bala.getByRole('heading', { name: 'Go in now' })).toBeVisible();
});

test('the demo is shared, so it hides numbers, locks its setup and still lets you add a clinic', async ({ page }) => {
  const name = `Visitor${unique()} Menon`;
  await page.goto('/c/firefly-eye');
  await expect(page.getByText('Demo clinic.')).toBeVisible();
  await page.goto('/c/neem-tree');
  const book = async () => {
    await page.getByRole('button', { name: 'Take a token for Dr. Imran Qureshi' }).click();
    await expect(page.getByLabel('Patient’s name')).toBeFocused();
    await page.getByLabel('Patient’s name').fill(name);
    await page.getByLabel('Mobile number').fill('9812345678');
    await page.getByRole('button', { name: 'Get my token' }).click();
  };
  await book();
  await expect(page.locator('.ring')).toBeVisible();
  const address = page.url();
  await page.goto('/c/neem-tree');
  await book();
  await page.getByRole('link', { name: /Open token/ }).click();
  await expect(page).toHaveURL(address);

  await page.goto('/sign-in');
  await page.getByRole('button', { name: 'Try the reception desk' }).click();
  await page.getByRole('button', { name: /Dr. Imran Qureshi/ }).click();
  await expect(page.locator('.patient', { hasText: name.replace('Menon', 'M.') })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('98123');
  await page.getByRole('link', { name: 'Setup' }).click();
  await expect(page.getByText('You’re looking at a shared demo.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Edit|Add a doctor|Save clinic/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Add your own clinic' }).click();
  await expect(page.getByLabel('Clinic name')).toBeVisible();
});

test('the waiting room screen fits every size, from a small phone to a TV', async ({ page }) => {
  for (const [width, height] of [[320, 640], [360, 740], [600, 900], [768, 1024], [1040, 700], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/c/neem-tree/screen');
    await expect(page.locator('.panel').first()).toBeVisible();
    // Everything that can be seen in a panel must end inside it.
    const outside = await page.evaluate(() => [...document.querySelectorAll('.panel')].flatMap((panel) => {
      const { left, right } = panel.getBoundingClientRect();
      const row = panel.querySelector('footer').getBoundingClientRect();
      return [...panel.querySelectorAll('h2, p, b, footer span')].filter((part) => {
        const box = part.getBoundingClientRect();
        const hidden = part.matches('footer *') && box.top >= row.bottom;
        return !hidden && (box.left < left || box.right > right);
      }).map((part) => part.textContent);
    }));
    expect.soft(outside, `${width}px`).toEqual([]);
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}px`).toBeLessThanOrEqual(0);
  }
});

test('a patient finds a doctor, fixes a mistake and gives up the place', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Find a clinic or doctor').fill('submarine');
  await page.keyboard.press('Enter');
  await expect(page.getByText('No clinic matches that')).toBeVisible();
  await page.getByLabel('Find a clinic or doctor').fill('dentist');
  await page.keyboard.press('Enter');
  await expect(page.locator('.clinic-card')).toHaveCount(1);
  await page.getByRole('link', { name: /Molar Street Dental/ }).click();
  await page.getByRole('button', { name: 'Take a token for Dr. George Kurian' }).click();

  await page.getByRole('button', { name: 'Get my token' }).click();
  await expect(page.getByText('Name needs at least 2 characters.')).toBeVisible();
  await page.getByLabel('Patient’s name').fill('Devika');
  await page.getByLabel('Mobile number').fill('12345');
  await page.getByRole('button', { name: 'Get my token' }).click();
  await expect(page.getByText('Enter a 10-digit mobile number.')).toBeVisible();
  await page.getByLabel('Mobile number').fill(`98${Math.floor(1e7 + Math.random() * 8e7)}`);
  await page.getByRole('button', { name: 'Get my token' }).click();
  await expect(page.locator('.ring')).toBeVisible();

  const address = page.url();
  await page.goto('/');
  await page.locator('.token-card').getByText('Devika').click();
  await expect(page).toHaveURL(address);
  await page.getByRole('button', { name: /I’m not coming/ }).click();
  await page.getByRole('button', { name: 'Give it up' }).click();
  await expect(page.getByRole('heading', { name: 'You gave up this token' })).toBeVisible();
});

test('every screen passes accessibility checks and never scrolls sideways', async ({ browser, contextOptions, page }) => {
  const check = async (target) => {
    await target.waitForTimeout(1200); // let the entrance movements finish
    const { violations } = await new AxeBuilder({ page: target }).analyze();
    expect.soft(violations.map((v) => `${target.url()} ${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
    expect(await target.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  };
  for (const [path, ready] of [['/', '.clinic-card'], ['/c/neem-tree', '.doctor'], ['/tokens', '.my-tokens'], ['/c/neem-tree/screen', '.panel'], ['/sign-in', '.entry'], ['/add-clinic', '.entry'], ['/nowhere', '.empty']]) {
    await page.goto(path);
    await expect(page.locator(ready).first()).toBeVisible();
    await check(page);
  }
  const patient = await takeToken(browser, contextOptions, '/c/molar-street', 'Ira', '20 min');
  await check(patient);
  await patient.getByRole('button', { name: /20 minutes away/ }).click();
  await check(patient);

  await page.goto('/sign-in');
  await page.getByRole('button', { name: 'Try the reception desk' }).click();
  await expect(page.locator('.call-next')).toBeVisible();
  await check(page);
  for (const [path, ready] of [['/desk/setup', '.setup'], ['/desk/poster', '.qr img']]) {
    await page.goto(path);
    await expect(page.locator(ready).first()).toBeVisible();
    await check(page);
  }
});
