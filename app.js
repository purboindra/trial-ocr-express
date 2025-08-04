require("dotenv").config();

var createError = require("http-errors");
var express = require("express");
var path = require("path");
var cookieParser = require("cookie-parser");
var logger = require("morgan");

var indexRouter = require("./routes/index");
var usersRouter = require("./routes/users");
var registerFaceRecognitionRouter = require("./routes/face-recognition/register");
var verifyFaceRecognitionRouter = require("./routes/face-recognition/verify");
var clearFaceRecognitionDBRouter = require("./routes/face-recognition/clear_db");
var usersFaceRecognitionRouter = require("./routes/face-recognition/get_users");
var uploadRouter = require("./routes/uploads");
var ktpRouter = require("./routes/ktp");
var spreadSheetsRouter = require("./routes/spreadsheets");
var app = express();
var initDB = require("./database/init");

// view engine setup
app.set("views", path.join(__dirname, "views"));
app.set("view engine", "jade");

app.use(logger("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

initDB();

/// LOAD MODELS
app.use("/models", express.static(path.join(__dirname, "public/models")));

/// LOAD IMAGE PATH
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use("/", indexRouter);
app.use("/users", usersRouter);

/// FACE RECOGNITION
app.use("/face-recognition/register", registerFaceRecognitionRouter);
app.use("/face-recognition/verify", verifyFaceRecognitionRouter);
app.use("/face-recognition/clear", clearFaceRecognitionDBRouter);
app.use("/face-recognition/users", usersFaceRecognitionRouter);

/// Invoice OCR
app.use("/uploads", uploadRouter);
app.use("/spreadsheets", spreadSheetsRouter);

/// KTP
app.use("/ktp", ktpRouter);

// catch 404 and forward to error handler
app.use(function (req, res, next) {
  next(createError(404));
});

// error handler
app.use(function (err, req, res, next) {
  // set locals, only providing error in development
  res.locals.message = err.message;
  res.locals.error = req.app.get("env") === "development" ? err : {};

  // render the error page
  res.status(err.status || 500);
  res.render("error");
});

module.exports = app;
