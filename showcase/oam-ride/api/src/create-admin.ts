import { config } from './config.js';
import { openDatabase } from './db/client.js';
import { migrate } from './db/migrate.js';
import { auditLog, users } from './db/schema.js';
import { hashPassword } from './auth/auth.service.js';
import { normalizePhone } from './domain/phone.js';

/**
 * Le premier compte d'administration, sur un vrai serveur. Le mot de passe passe
 * par l'environnement : dans les arguments, il resterait dans l'historique.
 */
const { DATABASE_URL } = config();
const { ADMIN_NAME: name, ADMIN_PASSWORD: password } = process.env;
const phone = normalizePhone(process.env.ADMIN_PHONE ?? '');
if (!name || !phone || !password || password.length < 12) {
  console.error('Donnez ADMIN_NAME, ADMIN_PHONE et ADMIN_PASSWORD (12 caractères au moins).');
  process.exit(1);
}

await migrate(DATABASE_URL);
const { db, pool } = openDatabase(DATABASE_URL);
try {
  const [admin] = await db
    .insert(users)
    .values({ role: 'admin', name, phone, passwordHash: await hashPassword(password) })
    .onConflictDoNothing()
    .returning({ id: users.id });
  if (admin) {
    await db.insert(auditLog).values({ actorId: admin.id, action: 'admin.created', target: name });
    console.log(`${name} peut entrer dans la console avec le ${phone}.`);
  } else {
    console.error(`Un compte existe déjà avec le ${phone}.`);
    process.exitCode = 1;
  }
} finally {
  await pool.end();
}
