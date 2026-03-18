import express from "express";
import multer from "multer";
import cors from "cors";
import path from "path";
import fs from "fs";
import { PDFParse } from "pdf-parse";
import { analyzeContract } from "./analyzer";

const app = express();
const PORT = parseInt(process.env.PORT || "3000");

const upload = multer({
  dest: "uploads/",
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "application/pdf",
      "text/plain",
      "image/png",
      "image/jpeg",
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, TXT, PNG, and JPEG files are accepted"));
    }
  },
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "contract-checker" });
});

// Analyze uploaded contract
app.post("/api/analyze", upload.single("contract"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }

    const state = req.body.state || undefined;
    let text = "";

    if (req.file.mimetype === "application/pdf") {
      const buffer = fs.readFileSync(req.file.path);
      const parser = new PDFParse(buffer);
      const data = await parser.getText();
      text = data.text;
    } else if (req.file.mimetype === "text/plain") {
      text = fs.readFileSync(req.file.path, "utf-8");
    } else {
      // For images, we'd need OCR — for MVP, reject
      fs.unlinkSync(req.file.path);
      res.status(400).json({
        error: "Image upload coming soon. For now, upload PDF or TXT.",
      });
      return;
    }

    // Clean up uploaded file
    fs.unlinkSync(req.file.path);

    if (!text.trim()) {
      res.status(400).json({ error: "Could not extract text from file" });
      return;
    }

    // Truncate to ~50k chars to stay within token limits
    if (text.length > 50000) {
      text = text.substring(0, 50000);
    }

    const result = await analyzeContract(text, state);
    res.json(result);
  } catch (err: any) {
    console.error("Analysis error:", err);
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: err.message || "Analysis failed" });
  }
});

// Analyze pasted text
app.post("/api/analyze-text", async (req, res) => {
  try {
    const { text, state } = req.body;
    if (!text || !text.trim()) {
      res.status(400).json({ error: "No contract text provided" });
      return;
    }

    const truncated = text.length > 50000 ? text.substring(0, 50000) : text;
    const result = await analyzeContract(truncated, state);
    res.json(result);
  } catch (err: any) {
    console.error("Analysis error:", err);
    res.status(500).json({ error: err.message || "Analysis failed" });
  }
});

app.listen(PORT, () => {
  console.log(`Contract Checker running on port ${PORT}`);
});
