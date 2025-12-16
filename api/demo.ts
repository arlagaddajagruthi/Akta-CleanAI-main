import { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(req: VercelRequest, res: VercelResponse) {
  const response = {
    message: "Hello from Express server",
  };
  res.status(200).json(response);
}
