import { createServer } from '../server';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const app = createServer();

// Wrap Express app to work with Vercel serverless
export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Express middleware expects Node.js http server request/response
  // We need to convert Vercel request/response to be compatible
  
  return new Promise((resolve) => {
    app(req as any, res as any);
    
    // Ensure response ends
    if (!res.writableEnded) {
      res.on('finish', () => resolve(undefined));
    } else {
      resolve(undefined);
    }
  });
}
