var express = require("express");
var router = express.Router();
const path = require("path");
const { JWT } = require("google-auth-library");
const serviceAccount = require(path.resolve("spreadsheets.json"));
const { GoogleSpreadsheet } = require("google-spreadsheet");

const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
];

const jwt = new JWT({
  email: serviceAccount.client_email,
  key: serviceAccount.private_key,
  scopes: SCOPES,
});

const doc = new GoogleSpreadsheet(
  "1tCEuiJ9bAovGDqLTyd6hWJ4EohXCdFxOI0j6FhHS190",
  jwt
);

router.get("/", async (req, res) => {
  try {
    await doc.loadInfo();

    console.log("Spreadsheet loaded:", doc.title, doc.spreadsheetId);

    const sheet = doc.sheetsByIndex[0];

    await sheet.addRow({
      "Invoice Number": "INV-12345",
      Date: "2023-10-01",
      Amount: 150.0,
      Operator: "John Doe",
      Address: "123 Main St, City, Country",
    });

    const rows = await sheet.getRows();

    console.log("Rows fetched:", rows.length);

    res.status(200).json({
      message: "Spreadsheet data fetched successfully",
      title: doc.title,
      sheetTitle: sheet.title,
      rowCount: sheet.rowCount,
    });
  } catch (error) {
    console.error("Error fetching spreadsheet data:", error);
    res.status(500).send("Error fetching spreadsheet data");
  }
});

module.exports = router;
