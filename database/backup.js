require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { getDb, resolveDbPath, closeDb } = require('../src/config/database');

async function createBackup() {
  const dbPath = resolveDbPath();
  if (!fs.existsSync(dbPath)) {
    throw new Error(`Database file not found at ${dbPath}`);
  }

  const backupDir = path.resolve(
    process.cwd(),
    process.env.BACKUP_DIR || './database/backups'
  );
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destPath = path.join(backupDir, `salesflow-backup-${stamp}.db`);

  const db = getDb();
  await db.backup(destPath);
  closeDb();
  return destPath;
}

if (require.main === module) {
  createBackup()
    .then((dest) => {
      console.log(`Backup created successfully: ${dest}`);
    })
    .catch((err) => {
      console.error('Backup failed:', err.message);
      process.exit(1);
    });
}

module.exports = { createBackup };
