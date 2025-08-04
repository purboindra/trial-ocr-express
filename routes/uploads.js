var express = require("express");
var router = express.Router();
var multer = require("multer");
var path = require("path");
var fs = require("fs");
var Tesseract = require("tesseract.js");
const sharp = require("sharp");
var path = require("path");

const { JWT } = require("google-auth-library");
const serviceAccount = require(path.resolve("spreadsheets.json"));
const { GoogleSpreadsheet } = require("google-spreadsheet");

var { GoogleGenerativeAI } = require("@google/generative-ai");

/// SPREAD SHEETS CONFIGURATION

const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
];

const jwt = new JWT({
  email: serviceAccount.client_email,
  key: serviceAccount.private_key,
  scopes: SCOPES,
});

const doc = new GoogleSpreadsheet("SPREDSHEETS_ID", jwt);

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, uniqueName);
  },
});

var upload = multer({ storage: storage });
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);

const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

async function enhanceImage(imagePath) {
  const outputPath = "uploads/enhanced_image.jpg";

  await sharp(imagePath)
    .resize(1200)
    .sharpen()
    .normalize()
    .removeAlpha()
    .toFile(outputPath);

  return outputPath;
}

/// SPREAD SHEETS

const updateSpreadShets = async ({
  invoiceNumber,
  date,
  time,
  fuelType,
  quantity,
  unit,
  unitPrice,
  totalAmount,
  stationName,
  stationAddress,
  paymentMethod,
}) => {
  try {
    await doc.loadInfo();

    const sheet = doc.sheetsByIndex[0];

    await sheet.addRow({
      "Invoice Number": invoiceNumber,
      Date: date,
      Time: time,
      "Fuel Type": fuelType,
      Quantity: quantity,
      "Unit/Unit Price": `${unit}/${unitPrice}`,
      "Total Amount": totalAmount,
      "Station Name": stationName,
      "Station Address": stationAddress,
      "Payment Method": paymentMethod,
    });

    const rows = await sheet.getRows();

    console.log("Rows fetched:", rows.length);
  } catch (error) {
    console.error("Error fetching spreadsheet data:", error);
  }
};

router.post("/", upload.single("invoice"), async (req, res) => {
  const imagePath = req.file.path;

  let enhancedImagePath = "";

  try {
    if (!req.file) {
      res.status(400).send("No file uploaded.");
      return;
    }

    enhancedImagePath = await enhanceImage(imagePath);

    const {
      data: { text: ocrText },
    } = await Tesseract.recognize(enhancedImagePath, "ind");

    console.log("OCR Text:", ocrText);

    const base64ImageFile = fs.readFileSync(enhancedImagePath, {
      encoding: "base64",
    });

    const prompt = [
      {
        inlineData: {
          mimeType: "image/jpeg",
          data: base64ImageFile,
        },
      },
      {
        text: `You are an intelligent assistant designed to extract key information from fuel invoice text.
Extract the following details from the provided text and return them as a JSON object. If user input it is not invoice, return error for them.
If a piece of information is not found, use \`null\` for its value.

**Expected JSON structure:**
\`\`\`json
{
  "invoice_number": "string | null",
  "date": "string (YYYY-MM-DD) | null",
  "time": "string (HH:MM) | null",
  "fuel_type": "string | null",
  "quantity": "number | null",
  "unit": "string (e.g., 'Liter', 'Galon') | null",
  "unit_price": "number | null",
  "total_amount": "number | null",
  "station_name": "string | null",
  "station_address": "string | null",
  "payment_method": "string | null"
}
\`\`\`'`,
      },
    ];

    const result = await model.generateContent(prompt);
    const response = result.response;
    let extractedDataText = response.text();

    console.log("Raw response text:", extractedDataText);

    if (extractedDataText.startsWith("```json")) {
      extractedDataText = extractedDataText
        .substring(7, extractedDataText.lastIndexOf("```"))
        .trim();
    }

    const invoiceData = JSON.parse(extractedDataText);
    console.log("Extracted Invoice Data:", invoiceData);

    await updateSpreadShets({
      invoiceNumber: invoiceData.invoice_number,
      date: invoiceData.date,
      time: invoiceData.time,
      fuelType: invoiceData.fuel_type,
      quantity: invoiceData.quantity,
      unit: invoiceData.unit,
      unitPrice: invoiceData.unit_price,
      totalAmount: invoiceData.total_amount,
      stationName: invoiceData.station_name,
      stationAddress: invoiceData.station_address,
      paymentMethod: invoiceData.payment_method,
    });

    res.status(200).json({
      message: "Invoice processed successfully",
      ocr_text: ocrText,
      extracted_data: invoiceData,
    });
    return;
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
    return;
  } finally {
    if (enhancedImagePath) {
      fs.unlink(enhancedImagePath, (err) => {
        if (err) console.error("Failed to delete image:", err);
      });
    }

    if (imagePath) {
      fs.unlink(imagePath, (err) => {
        if (err) console.error("Failed to delete image:", err);
      });
    }
  }
});

const SPREADSHEETS_ID = "1tCEuiJ9bAovGDqLTyd6hWJ4EohXCdFxOI0j6FhHS190";

module.exports = router;
