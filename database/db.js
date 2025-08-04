var Database = require("better-sqlite3");
var db = new Database("face_recognition.db", { verbose: console.log });

module.exports = db;
