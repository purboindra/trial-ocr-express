var express = require("express");
var router = express.Router();

const db = require("../../database/db");

router.delete("/", async (req, res) => {
  db.exec("DELETE FROM face_users");
  res.status(200).json({ message: "Database cleared" });
  return;
});

module.exports = router;
