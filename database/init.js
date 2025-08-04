const db = require("./db");

function initializeDB() {
  db.exec(`
      CREATE TABLE IF NOT EXISTS face_users (
        email TEXT PRIMARY KEY,
        descriptor TEXT NOT NULL,
        image_path TEXT
      )
    `);
}

module.exports = initializeDB;
