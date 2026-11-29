const { spawnSync } = require('node:child_process');

test('el cliente acepta el contrato y rechaza respuestas inválidas', () => {
  const check = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
    import assert from 'node:assert/strict';
    import { fetchFoundationStatus } from './packages/contracts/dist/index.js';
    globalThis.fetch = async () => new Response(JSON.stringify({ service: 'bla-amor-api', stage: 'foundation' }));
    assert.deepEqual(await fetchFoundationStatus('http://localhost'), { service: 'bla-amor-api', stage: 'foundation' });
    globalThis.fetch = async () => new Response('{}');
    await assert.rejects(() => fetchFoundationStatus('http://localhost'), /contrato/);
    globalThis.fetch = async () => new Response('', {status: 503});
    await assert.rejects(() => fetchFoundationStatus('http://localhost'), /disponible/);
  `,
    ],
    { encoding: 'utf8' },
  );
  if (check.status !== 0) throw new Error(check.stderr);
});
