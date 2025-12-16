import { createServer } from "../server";

// Create Express app instance
const app = createServer();

// Vercel serverless handler - works with any req/res objects
export default function handler(req: any, res: any) {
  // Set up proper headers for CORS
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
  app(req, res);
}
