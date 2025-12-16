import { createServer } from "../server";
import type { VercelRequest, VercelResponse } from "@vercel/node";

// Create Express app instance
const app = createServer();

// Vercel serverless handler
export default function handler(req: VercelRequest, res: VercelResponse) {
  // Set up proper headers for CORS and content type
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, OPTIONS",
  );
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  // Handle preflight requests
  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  // Pass request to Express app
  // VercelRequest/VercelResponse are compatible with Express middleware
  app(req as any, res as any);
}
