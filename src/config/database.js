const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');

let dbInstance = null;

function resolveDbPath() {
  const configured = process.env.DB_PATH || './database/salesflow.db';
  if (configured === ':memory:') return ':memory:';
  return path.resolve(process.cwd(), configured);
}

function getDb() {
  if (dbInstance) return dbInstance;

  const dbPath = resolveDbPath();
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  dbInstance = new Database(dbPath);
  dbInstance.pragma('foreign_keys = ON');
  if (dbPath !== ':memory:') {
    dbInstance.pragma('journal_mode = WAL');
  }
  return dbInstance;
}

function setDbForTesting(customDb) {
  dbInstance = customDb;
  if (dbInstance) {
    dbInstance.pragma('foreign_keys = ON');
  }
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  getDb,
  resolveDbPath,
  setDbForTesting,
  closeDb,
};
