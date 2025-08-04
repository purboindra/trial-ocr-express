var express = require("express");
var router = express.Router();
var multer = require("multer");
var path = require("path");
var fs = require("fs");
var Tesseract = require("tesseract.js");
const sharp = require("sharp");
var path = require("path");
const { Jimp } = require("jimp");

function parseKTPData(text) {
  const ktpData = {};

  // Normalize common OCR errors before parsing
  let cleanedText = text
    .toUpperCase() // Convert everything to uppercase for consistent matching
    .replace(/O/g, "0") // Replace 'O' with '0'
    .replace(/I/g, "1") // Replace 'I' with '1'
    .replace(/L/g, "1") // Replace 'L' with '1'
    .replace(/S/g, "5") // Replace 'S' with '5'
    .replace(/B/g, "8") // Replace 'B' with '8'
    .replace(/Z/g, "2") // Replace 'Z' with '2'
    .replace(/G/g, "6") // Replace 'G' with '6'
    .replace(/A/g, "4") // Replace 'A' with '4' (if common, be careful)
    .replace(/E/g, "3") // Replace 'E' with '3' (if common, be careful)
    .replace(/[\s\t]+/g, " ") // Replace multiple spaces/tabs with single space
    .replace(/(\r\n|\n|\r)/gm, " ") // Replace all newlines with single space
    .trim();

  console.log(
    "Cleaned text for parsing (after aggressive cleanup):",
    cleanedText
  );

  // Use more robust patterns that capture the value after the label
  const patterns = {
    // NIK: flexible label, capture 16 digits (allowing spaces in between for OCR errors)
    nik: /(?:N1K|NIK)\s*[:\s-]*(\d[\d\s]{14}\d|\d{16})/i,
    // Nama: flexible label, capture everything until next label or end of line
    nama: /(?:Nama|NAMA)\s*[:\s]*(.+)/i,
    // Tempat/Tgl Lahir: capture place and date
    tempatTglLahir:
      /(?:Tempat\/Tgl Lahir|Tempat Tgl Lahir)\s*[:\s]*(.+?),\s*(\d{2}[- ]\d{2}[- ]\d{4})/i,
    // Jenis Kelamin: capture LAKI-LAKI or PEREMPUAN
    jenisKelamin:
      /(?:Jenis Kelamin|Jenis Kel)\s*[:\s]*(LAKI-LAKI|LAKI-LAKI|PRIA|PEREMPUAN|WANITA)\s*(?:Gol\.?\s*Darah)?/i,
    // Gol. Darah: capture A, B, AB, O
    golDarah: /(?:Gol\.?\s*Darah)\s*[:\s]*([A|B|AB|O])/,
    // Alamat: capture everything until next label or end of line
    alamat: /(?:Alamat)\s*[:\s]*(.+)/i,
    // RT/RW: capture digits/digits
    rtrw: /(?:RT\/RW|RTRW)\s*[:\s]*(\d{3}\s*\/\s*\d{3})/,
    // Kel/Desa: capture everything until next label or end of line
    kelDesa: /(?:Kel\/Desa|Kel Desa|Desa)\s*[:\s]*(.+)/i,
    // Kecamatan: capture everything until next label or end of line
    kecamatan: /(?:Kecamatan|Kec)\s*[:\s]*(.+)/i,
    // Agama: capture known religions
    agama: /(?:Agama)\s*[:\s]*(ISLAM|KRISTEN|KATOLIK|HINDU|BUDDHA|KONGHUCU)/i,
    // Status Perkawinan: capture known statuses
    statusPerkawinan:
      /(?:Status Perkawinan|Status)\s*[:\s]*(BELUM KAWIN|KAWIN|CERAI HIDUP|CERAI MATI)/i,
    // Pekerjaan: capture everything until next label or end of line
    pekerjaan: /(?:Pekerjaan)\s*[:\s]*(.+)/i,
    // Kewarganegaraan: capture WNI or WNA
    kewarganegaraan: /(?:Kewarganegaraan|Kewarganegaraan)\s*[:\s]*(WNI|WNA)/i,
    // Berlaku Hingga: capture date
    berlakuHingga:
      /(?:Berlaku Hingga|Berlaku)\s*[:\s]*(\d{2}[- ]\d{2}[- ]\d{4}|SEUMUR HIDUP)/i,
    // Issue Date (often at the bottom right)
    issueDate: /\b(\d{2}-\d{2}-\d{4})\b(?!\s*Berlaku Hingga)/, // Date not followed by "Berlaku Hingga"
  };

  // --- Process each field using regex ---

  // NIK
  const nikMatch = cleanedText.match(patterns.nik);
  if (nikMatch && nikMatch[1]) {
    ktpData.nik = nikMatch[1].replace(/\s/g, ""); // Remove spaces from NIK
  } else {
    // Fallback: search for any 16-digit number if labeled NIK not found
    const fallbackNikMatch = cleanedText.match(/\b\d{16}\b/);
    if (fallbackNikMatch) ktpData.nik = fallbackNikMatch[0];
  }

  // Nama
  const namaMatch = cleanedText.match(patterns.nama);
  if (namaMatch && namaMatch[1]) {
    ktpData.nama = namaMatch[1].split("\n")[0].trim(); // Take only the first line after "Nama :"
  }

  // Tempat/Tgl Lahir
  const ttlMatch = cleanedText.match(patterns.tempatTglLahir);
  if (ttlMatch) {
    ktpData.tempatLahir = ttlMatch[1].trim();
    ktpData.tanggalLahir = ttlMatch[2].trim().replace(/\s/g, "-"); // Normalize date format
  }

  // Jenis Kelamin & Gol. Darah (often on the same line)
  const jkMatch = cleanedText.match(patterns.jenisKelamin);
  if (jkMatch) {
    ktpData.jenisKelamin = jkMatch[1].trim();
  }
  const gdMatch = cleanedText.match(patterns.golDarah);
  if (gdMatch) {
    ktpData.golDarah = gdMatch[1].trim();
  }

  // Alamat
  const alamatMatch = cleanedText.match(patterns.alamat);
  if (alamatMatch && alamatMatch[1]) {
    ktpData.alamat = alamatMatch[1].split("\n")[0].trim(); // Take only the first line
  }

  // RT/RW
  const rtrwMatch = cleanedText.match(patterns.rtrw);
  if (rtrwMatch && rtrwMatch[1]) {
    ktpData.rtrw = rtrwMatch[1].replace(/\s/g, ""); // Remove spaces from RT/RW
  }

  // Kel/Desa
  const kelDesaMatch = cleanedText.match(patterns.kelDesa);
  if (kelDesaMatch && kelDesaMatch[1]) {
    ktpData.kelDesa = kelDesaMatch[1].split("\n")[0].trim();
  }

  // Kecamatan
  const kecamatanMatch = cleanedText.match(patterns.kecamatan);
  if (kecamatanMatch && kecamatanMatch[1]) {
    ktpData.kecamatan = kecamatanMatch[1].split("\n")[0].trim();
  }

  // Agama
  const agamaMatch = cleanedText.match(patterns.agama);
  if (agamaMatch) {
    ktpData.agama = agamaMatch[1].trim();
  }

  // Status Perkawinan
  const statusKawinMatch = cleanedText.match(patterns.statusPerkawinan);
  if (statusKawinMatch) {
    ktpData.statusPerkawinan = statusKawinMatch[1].trim();
  }

  // Pekerjaan
  const pekerjaanMatch = cleanedText.match(patterns.pekerjaan);
  if (pekerjaanMatch && pekerjaanMatch[1]) {
    ktpData.pekerjaan = pekerjaanMatch[1].split("\n")[0].trim();
  }

  // Kewarganegaraan
  const kewarganegaraanMatch = cleanedText.match(patterns.kewarganegaraan);
  if (kewarganegaraanMatch) {
    ktpData.kewarganegaraan = kewarganegaraanMatch[1].trim();
  }

  // Berlaku Hingga
  const berlakuHinggaMatch = cleanedText.match(patterns.berlakuHingga);
  if (berlakuHinggaMatch) {
    ktpData.berlakuHingga = berlakuHinggaMatch[1].trim().replace(/\s/g, "-");
  }

  const provinsiMatch = cleanedText.match(patterns.provinsi);

  if (provinsiMatch) {
    ktpData.provinsi = provinsiMatch[1];
  }
  const kabupatenMatch = cleanedText.match(patterns.kabupaten);
  if (kabupatenMatch) {
    ktpData.kabupaten = kabupatenMatch[1];
  }

  const issueDateMatch = cleanedText.match(patterns.issueDate);
  if (issueDateMatch) {
    ktpData.issueDate = issueDateMatch[1].trim().replace(/\s/g, "-");
  }

  return ktpData;
}

async function enhanceImage(imagePath) {
  const outputPath = "uploads/enhanced_image.jpg";

  const image = await Jimp.read(imagePath);
  image.greyscale().autocrop().contrast(0.5).normalize();

  await image.write(outputPath);
  return outputPath;
}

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

router.post("/upload", upload.single("ktpImage"), async (req, res) => {
  const imagePath = req.file.path;

  let enhancedImagePath = "";
  const worker = await Tesseract.createWorker("ind");

  try {
    if (!req.file) {
      res.status(400).send("No KTP uploaded.");
      return;
    }

    await worker.reinitialize("ind");
    await worker.setParameters({
      tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-, /", // Add / for RT/RW
      preserve_interword_spaces: "1",
      user_defined_dpi: "600",

      tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK,
    });

    const imagePath = req.file.path;
    enhancedImagePath = await enhanceImage(imagePath);

    const {
      data: { text: rawTextExtracted },
    } = await worker.recognize(enhancedImagePath);

    console.log("Raw Text Extracted:", rawTextExtracted);

    const parsedData = parseKTPData(rawTextExtracted);

    console.log("Parsed KTP Data:", parsedData);

    res.status(200).json({
      message: "KTP data extracted successfully.",
      data: parsedData,
    });
  } catch (error) {
    console.error("Error processing KTP image:", error);
    res.status(500).send("Error processing KTP image.");
  } finally {
    await worker.terminate();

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

module.exports = router;
