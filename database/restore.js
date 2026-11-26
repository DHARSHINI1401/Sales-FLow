require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const { resolveDbPath } = require('../src/config/database');

function restoreBackup(backupFileArg) {
  const backupDir = path.resolve(
    process.cwd(),
    process.env.BACKUP_DIR || './database/backups'
  );

  let sourcePath = backupFileArg
    ? path.resolve(process.cwd(), backupFileArg)
    : null;

  if (!sourcePath) {
    if (!fs.existsSync(backupDir)) {
      throw new Error(`Backup directory does not exist: ${backupDir}`);
    }
    const backups = fs
      .readdirSync(backupDir)
      .filter((f) => f.endsWith('.db'))
      .sort()
      .reverse();
    if (backups.length === 0) {
      throw new Error('No .db backup files found to restore.');
    }
    sourcePath = path.join(backupDir, backups[0]);
  }

  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Backup file not found: ${sourcePath}`);
  }

  // Verify the backup SQLite file integrity before overwriting live DB
  const checkDb = new Database(sourcePath, { readonly: true });
  const integrity = checkDb.pragma('integrity_check', { simple: true });
  checkDb.close();
  if (integrity !== 'ok') {
    throw new Error(`Backup integrity check failed: ${integrity}`);
  }

  const targetPath = resolveDbPath();
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });

  // Remove WAL/SHM sidecar files if present before copying restored file
  for (const suffix of ['-wal', '-shm']) {
    if (fs.existsSync(`${targetPath}${suffix}`)) {
      fs.unlinkSync(`${targetPath}${suffix}`);
    }
  }

  fs.copyFileSync(sourcePath, targetPath);
  return { sourcePath, targetPath };
}

if (require.main === module) {
  try {
    const arg = process.argv[2];
    const result = restoreBackup(arg);
    console.log(`Restored database from ${result.sourcePath} -> ${result.targetPath}`);
  } catch (err) {
    console.error('Restore failed:', err.message);
    process.exit(1);
  }
}

module.exports = { restoreBackup };
