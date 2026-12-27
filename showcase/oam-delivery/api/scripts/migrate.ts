import { config } from '../src/config.js';
import { migrate } from '../src/db/migrate.js';

await migrate(config().DATABASE_URL);
console.log('Base à jour.');
