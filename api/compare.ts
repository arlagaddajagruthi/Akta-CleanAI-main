import { VercelRequest, VercelResponse } from '@vercel/node';
import busboy from 'busboy';
import { handleCompare, compareMdw } from '../server/routes/compare';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Use the existing multer middleware and handler
  // Note: This requires express-compatible request/response objects
  // For serverless, we need to wrap the Express handler

  // Import multer setup from compare route
  const parseForm = new Promise((resolve, reject) => {
    const bb = busboy({ headers: req.headers });
    const files: Record<string, Buffer[]> = {};
    const fields: Record<string, string> = {};

    bb.on('file', (fieldname, file, info) => {
      const chunks: Buffer[] = [];
      file.on('data', (chunk) => {
        chunks.push(chunk);
      });
      file.on('end', () => {
        if (!files[fieldname]) files[fieldname] = [];
        files[fieldname].push(Buffer.concat(chunks));
      });
    });

    bb.on('field', (fieldname, val) => {
      fields[fieldname] = val;
    });

    bb.on('finish', () => {
      resolve({ files, fields });
    });

    bb.on('error', reject);

    bb.end(req.body);
  });

  try {
    const { files } = (await parseForm) as any;

    // Attach files to request in Express-compatible format
    const mockReq = {
      files: Object.fromEntries(
        Object.entries(files).map(([key, buffers]: any) => [
          key,
          buffers.map((buffer: Buffer, idx: number) => ({
            originalname: `file-${idx}`,
            mimetype: 'application/octet-stream',
            buffer,
            size: buffer.length,
          })),
        ])
      ),
      body: {},
    } as any;

    const mockRes = {
      status: (code: number) => ({
        json: (data: any) => {
          res.status(code).json(data);
        },
      }),
      json: (data: any) => {
        res.json(data);
      },
    } as any;

    await handleCompare(mockReq, mockRes);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Internal error' });
  }
}
