var express = require("express");
var router = express.Router();
var path = require("path");

const faceapi = require("face-api.js");
const canvas = require("canvas");

const MODEL_PATH = path.join(__dirname, "../public/models");

const { Canvas, Image, ImageData } = canvas;
faceapi.env.monkeyPatch({ Canvas, Image, ImageData });

router.get("/", async (req, res) => {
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

  console.log("Load face recognition models", faceapi.nets);
  try {
    res.status(200).json({
      message: "face-recognition",
    });
    return;
  } catch (error) {
    console.error("Error face-recognition");
    res.status(500).json({ error: "Internal server error" });
  }
});

module.exports = router;
