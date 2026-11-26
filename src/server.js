require('dotenv').config();
const { createApp } = require('./app');
const { runMigrations } = require('../database/migrate');
const { getDb } = require('./config/database');

const PORT = Number(process.env.PORT) || 3000;

function startServer() {
  const db = getDb();
  runMigrations(db);

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`SalesFlow CRM server listening on http://localhost:${PORT}`);
  });
}

startServer();
