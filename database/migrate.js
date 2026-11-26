require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { getDb, closeDb } = require('../src/config/database');

function runMigrations(dbInstance = null) {
  const ownConnection = !dbInstance;
  const db = dbInstance || getDb();
  const migrationsDir = path.join(__dirname, 'migrations');

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all();
  const applied = new Set(appliedRows.map((r) => r.version));

  const insertMigration = db.prepare(
    'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)'
  );

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const migrateTx = db.transaction(() => {
      db.exec(sql);
      insertMigration.run(file, new Date().toISOString());
    });
    migrateTx();
    if (ownConnection) {
      console.log(`Applied migration: ${file}`);
    }
  }

  if (ownConnection) {
    closeDb();
  }
}

if (require.main === module) {
  try {
    runMigrations();
    console.log('Database migrations completed successfully.');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
}

module.exports = { runMigrations };
