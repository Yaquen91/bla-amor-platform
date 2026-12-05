import { expect, test } from '@playwright/test';

test('el administrador entra, conserva su sesión y pierde acceso al salir', async ({
  page,
}) => {
  const email = process.env.LOCAL_ADMIN_EMAIL;
  const password = process.env.LOCAL_ADMIN_PASSWORD;
  if (!email || !password)
    throw new Error('Configurá una cuenta ficticia para las pruebas.');
  const endpoint = 'http://127.0.0.1:3001/admin/me';
  expect((await page.request.get(endpoint)).status()).toBe(401);
  expect(
    (
      await page.request.post('http://127.0.0.1:3001/api/auth/sign-up/email', {
        data: { name: 'Invitado', email: 'invitado@example.test', password },
      })
    ).status(),
  ).toBe(404);
  await page.goto('http://127.0.0.1:5173');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill('incorrecta-de-prueba');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'El correo o la contraseña son incorrectos.',
  );
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(
    page.getByRole('heading', { name: 'Pedidos', exact: true }),
  ).toBeVisible();
  expect(await (await page.request.get(endpoint)).json()).toMatchObject({
    role: 'administrator',
  });
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Pedidos', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(
    page.getByRole('button', { name: 'Iniciar sesión' }),
  ).toBeVisible();
  expect((await page.request.get(endpoint)).status()).toBe(401);
});
