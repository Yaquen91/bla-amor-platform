import { expect, test } from '@playwright/test';

for (const [app, port] of [
  ['storefront', 3000],
  ['backoffice', 5173],
  ['POS', 5174],
] as const) {
  test(`${app} consulta la API`, async ({ page }) => {
    await page.goto(`http://127.0.0.1:${port}`);
    await page.getByRole('button', { name: 'Comprobar API' }).click();
    await expect(page.getByRole('status')).toHaveText(
      'API conectada: bla-amor-api',
    );
  });
}

test('OpenAPI publica el contrato de prueba', async ({ request }) => {
  const response = await request.get('http://127.0.0.1:3001/docs-json');
  expect(response.ok()).toBeTruthy();
  expect(await response.json()).toHaveProperty([
    'paths',
    '/foundation/status',
    'get',
  ]);
});

test('NestJS consulta PostgreSQL y encuentra el esquema migrado', async ({
  request,
}) => {
  const response = await request.get('http://127.0.0.1:3001/ready');
  expect(response.ok()).toBeTruthy();
  expect(await response.json()).toEqual({ status: 'ready' });
});
