var express = require("express");
var router = express.Router();
var multer = require("multer");
const fs = require("fs");

var path = require("path");
const db = require("../../database/db");

const faceapi = require("face-api.js");
const canvas = require("canvas");
const faceDB = require("../constants/face_db");

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);

    const { email } = req.body;

    console.log("email", email, req.body);

    cb(null, `${email}${ext}`);
  },
});

var upload = multer({ storage: storage });

router.post("/", upload.single("image"), async (req, res) => {
  const file = req.file;

  const MODEL_PATH = path.join(__dirname, "../../public/models");

  console.log(`MODEL_PATH: ${MODEL_PATH}`);
  console.log(`DIR NAME: ${__dirname}`);

  const { Canvas, Image, ImageData, loadImage } = canvas;
  faceapi.env.monkeyPatch({ Canvas, Image, ImageData });

  await faceapi.nets.ssdMobilenetv1.loadFromDisk(
    `${MODEL_PATH}/ssd_mobilenetv1`
  );
  await faceapi.nets.faceLandmark68Net.loadFromDisk(
    `${MODEL_PATH}/face_landmark_68`
  );
  await faceapi.nets.faceRecognitionNet.loadFromDisk(
    `${MODEL_PATH}/face_recognition`
  );
  await faceapi.nets.tinyFaceDetector.loadFromDisk(
    `${MODEL_PATH}/tiny_face_detector`
  );

  if (!file) {
    res.status(400).json({
      message: "Image is required",
    });
    return;
  }

  const { email } = req.body;

  if (!email) {
    res.status(400).json({
      message: "Email is required",
    });
    return;
  }

  try {
    const users = db.prepare("SELECT * FROM face_users").all();

    const labeledDescriptors = users.map((user) => {
      return new faceapi.LabeledFaceDescriptors(user.email, [
        new Float32Array(JSON.parse(user.descriptor)),
      ]);
    });

    const stmt = db.prepare("SELECT * FROM face_users WHERE email = ?");

    const user = stmt.get(email);

    if (!user) {
      res.status(400).json({
        message: "No face registered for this email",
      });
      return;
    }

    const img = await loadImage(file.path);

    const singleResult = await faceapi
      .detectSingleFace(img)
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!singleResult) {
      res.status(400).json({
        message: "No face detected",
        code: "DETECTING_DESCRIPTOR_ERROR",
      });
      return;
    }

    const faceMatcher = new faceapi.FaceMatcher(labeledDescriptors, 0.5);

    const storedDescriptor = JSON.parse(user.descriptor);
    const bestMatch = faceMatcher.findBestMatch(singleResult.descriptor);

    if (bestMatch.label === "unknown") {
      res.status(401).json({
        matched: false,
        label: null,
        distance: bestMatch.distance,
        message: "Oops.. face not recognized.",
      });
      return;
    }

    if (bestMatch.label !== email) {
      res.status(400).json({
        matched: false,
        identifiedAs: bestMatch.label,
        distance: bestMatch.distance,
        message: `Oops.. this face belongs to ${bestMatch.label}`,
      });
      return;
    }

    res.status(200).json({
      matched: true,
      identifiedAs: bestMatch.label,
      distance: bestMatch.distance,
      message: "Face verified successfully",
    });
  } catch (error) {
    console.error("Error register face", error);
    res.status(500).json({
      message: "Error register face",
    });
    return;
  }
});

module.exports = router;
