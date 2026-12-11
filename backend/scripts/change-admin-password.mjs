import 'dotenv/config';
import { emitKeypressEvents } from 'node:readline';
import { hash } from 'bcryptjs';
import { Client } from 'pg';

function readSecret(label) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Ejecuta este comando directamente en una terminal interactiva.');
  }

  emitKeypressEvents(input);
  input.setRawMode(true);
  input.resume();
  process.stdout.write(label);

  return new Promise((resolve, reject) => {
    let value = '';

    function finish(error) {
      input.setRawMode(false);
      input.pause();
      input.off('keypress', onKeypress);
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    }

    function onKeypress(character, key) {
      if (key?.ctrl && key.name === 'c') {
        finish(new Error('Cambio cancelado.'));
      } else if (key?.name === 'return' || key?.name === 'enter') {
        finish();
      } else if (key?.name === 'backspace') {
        value = value.slice(0, -1);
        process.stdout.write('\b \b');
      } else if (character && !key?.ctrl && !key?.meta) {
        value += character;
        process.stdout.write('*');
      }
    }

    input.on('keypress', onKeypress);
  });
}

const username = (process.env.ADMIN_USERNAME ?? 'admin').trim().toLowerCase();
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('Falta DATABASE_URL en backend/.env.');
}

const password = await readSecret('Nueva contraseña (mínimo 12 caracteres): ');
const confirmation = await readSecret('Repítela para confirmar: ');

if (password.length < 12) {
  throw new Error('La contraseña debe tener al menos 12 caracteres.');
}
if (password !== confirmation) {
  throw new Error('Las contraseñas no coinciden. No se modificó la cuenta.');
}

const client = new Client({
  connectionString,
  ssl:
    process.env.DATABASE_SSL === 'true' ||
    (process.env.NODE_ENV === 'production' && process.env.DATABASE_SSL !== 'false')
      ? {
          rejectUnauthorized:
            process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
        }
      : false,
});

try {
  await client.connect();
  const result = await client.query(
    // token_version + 1 cierra las sesiones abiertas de esa cuenta.
    `UPDATE users
     SET password_hash = $1, token_version = token_version + 1, updated_at = NOW()
     WHERE username = $2`,
    [await hash(password, 12), username],
  );

  if (result.rowCount === 0) {
    throw new Error(`No existe la cuenta "${username}" en esta base de datos.`);
  }

  console.log(`Contraseña actualizada para "${username}".`);
} finally {
  await client.end();
}
