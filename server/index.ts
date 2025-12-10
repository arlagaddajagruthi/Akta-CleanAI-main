import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { compareMdw, handleCompare, handleCompareText, compareFixedMdw, handleCompareFixed, handleCompareFixedText } from "./routes/compare";

export function createServer() {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json({ limit: "25mb" }));
  app.use(express.urlencoded({ extended: true, limit: "25mb" }));

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.get("/api/demo", handleDemo);

  // File comparison route (multipart)
  app.post("/api/compare", compareMdw, handleCompare);
  // Client-side OCR result route (JSON texts)
  app.post("/api/compare-text", handleCompareText);

  // Fixed-mode: SOP/Recipe are stored internally; user uploads Report + Batch Record
  app.post("/api/compare-fixed", compareFixedMdw, handleCompareFixed);
  app.post("/api/compare-fixed-text", handleCompareFixedText);

  return app;
}
