import { test, expect } from '@playwright/test';

test('guest home links to search and lookup', async ({ page }) => {
  await page.goto('/en');
  await expect(page.getByText('Haven Heights').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /browse stays|book/i }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /look up booking/i })).toBeVisible();
});

test('guest search loads catalog units and can search availability', async ({ page }) => {
  await page.route('**/v1/public/units**', async (route) => {
    await route.fulfill({
      json: [
        {
          id: 'u1',
          name: 'Unit A',
          propertyId: 'p1',
          maxGuests: 2,
          baseRateMinor: 10000,
          currency: 'GHS',
          bookingMode: 'instant',
          unitType: 'apartment',
        },
      ],
    });
  });
  await page.route('**/v1/availability**', async (route) => {
    await route.fulfill({
      json: [
        {
          id: 'u1',
          name: 'Unit A',
          propertyId: 'p1',
          maxGuests: 2,
          baseRateMinor: 10000,
          currency: 'GHS',
          bookingMode: 'instant',
        },
      ],
    });
  });
  await page.goto('/en/search');
  await expect(page.getByRole('heading', { name: 'Find your stay' })).toBeVisible();
  await expect(page.getByText('Unit A')).toBeVisible();
  await page.getByLabel('Check-in').fill('2026-12-20');
  await page.getByLabel('Check-out').fill('2026-12-22');
  await page.getByRole('button', { name: /search availability/i }).click();
  await expect(page.getByRole('heading', { name: 'Available units' })).toBeVisible();
});

test('guest unit page gets quote and creates booking', async ({ page }) => {
  await page.route('**/v1/units/u1/quote**', async (route) => {
    await route.fulfill({
      json: { currency: 'GHS', nights: 2, subtotalMinor: 20000, taxMinor: 0, totalMinor: 20000 },
    });
  });
  await page.route('**/v1/public/bookings', async (route) => {
    await route.fulfill({
      json: { id: 'b1', reference: 'BK-TEST-1234', status: 'PENDING_PAYMENT' },
    });
  });
  await page.goto('/en/units/u1?checkIn=2026-12-20&checkOut=2026-12-22&guests=2');
  await expect(page.getByRole('heading', { name: 'Book this unit' })).toBeVisible();
  await page.getByRole('button', { name: /update quote/i }).click();
  await expect(page.getByText('200.00').first()).toBeVisible();
  await page.getByLabel('Full name').fill('Ama Mensah');
  await page.getByLabel('Email').fill('ama@example.com');
  await page.getByRole('button', { name: /confirm booking/i }).click();
  await expect(page).toHaveURL(/\/en\/confirmation\/BK-TEST-1234/);
  await expect(page.getByText('BK-TEST-1234')).toBeVisible();
});

test('guest booking lookup uses reference and contact', async ({ page }) => {
  await page.route('**/v1/public/bookings/lookup', async (route) => {
    const body = route.request().postDataJSON() as { reference?: string };
    if (body.reference === 'BK-TEST-1234') {
      await route.fulfill({
        json: {
          reference: 'BK-TEST-1234',
          status: 'CONFIRMED',
          guest_name: 'Ama Mensah',
          check_in: '2026-12-20',
          check_out: '2026-12-22',
          currency: 'GHS',
          totalMinor: 20000,
        },
      });
    } else {
      await route.fulfill({
        status: 404,
        json: { error: { code: 'NOT_FOUND', message: 'Booking not found' } },
      });
    }
  });
  await page.goto('/en/bookings/lookup');
  await page.getByLabel('Booking reference').fill('BK-TEST-1234');
  await page.getByLabel('Email').fill('ama@example.com');
  await page.getByRole('button', { name: /look up booking/i }).click();
  await expect(page.getByText('CONFIRMED')).toBeVisible();
  await expect(page.getByText('Ama Mensah')).toBeVisible();
});
