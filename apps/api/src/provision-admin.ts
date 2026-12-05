import { config } from 'dotenv';
import { resolve } from 'node:path';
import { createDatabase } from './database.js';
import { createIdentity } from './identity.js';

config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });

async function provision() {
  const { DATABASE_URL, AUTH_SECRET, LOCAL_ADMIN_EMAIL, LOCAL_ADMIN_PASSWORD } =
    process.env;
  if (
    process.env.NODE_ENV === 'production' ||
    !DATABASE_URL ||
    !AUTH_SECRET ||
    !LOCAL_ADMIN_EMAIL?.toLowerCase().endsWith('@example.test') ||
    !LOCAL_ADMIN_PASSWORD
  ) {
    throw new Error(
      'Configurá una base local y una cuenta ficticia @example.test.',
    );
  }
  const databaseUrl = new URL(DATABASE_URL);
  if (
    !['127.0.0.1', 'localhost'].includes(databaseUrl.hostname) ||
    databaseUrl.pathname !== '/bla_foundation'
  ) {
    throw new Error(
      'La cuenta de prueba requiere la base local bla_foundation.',
    );
  }
  const db = createDatabase(DATABASE_URL);
  try {
    const operationalRole = (['pos', 'control', 'stock'] as const).find(
      (role) => process.argv.includes('--' + role),
    );
    const role =
      operationalRole ??
      (process.argv.includes('--cashier') ? 'cashier' : 'administrator');
    if (role === 'administrator' && (await db.user.count({ where: { role } })))
      throw new Error('Ya existe una cuenta en esta base.');
    const auth = createIdentity(
      db,
      AUTH_SECRET,
      'http://127.0.0.1:3001',
      [],
      role,
    );
    await auth.api.signUpEmail({
      body: {
        name:
          role === 'administrator'
            ? 'Administración'
            : 'Perfil de prueba ' + role,
        email: LOCAL_ADMIN_EMAIL,
        password: LOCAL_ADMIN_PASSWORD,
      },
    });
    console.log('Cuenta local de prueba creada.');
  } finally {
    await db.$disconnect();
  }
}

void provision().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Falló el alta local.',
  );
  process.exitCode = 1;
});
