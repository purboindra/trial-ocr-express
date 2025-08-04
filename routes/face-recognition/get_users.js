var express = require("express");
var router = express.Router();

const db = require("../../database/db");

router.get("/users", (req, res) => {
  const stmt = db.prepare("SELECT email, image_path FROM face_users");
  const users = stmt.all();

  res.status(200).json({
    users: users.map((u) => ({
      email: u.email,
      imageUrl: `${req.protocol}://${req.get("host")}/${u.image_path}`,
    })),
  });
});

module.exports = router;
