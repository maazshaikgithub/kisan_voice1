// Vercel Serverless Entry Point for Kisan Voice Express Backend
import app from '../server/index.js';

export default function handler(req, res) {
  // Ensure Express receives /api/... path cleanly under Vercel rewrites
  if (req.url && !req.url.startsWith('/api')) {
    req.url = '/api' + (req.url.startsWith('/') ? req.url : `/${req.url}`);
  }
  return app(req, res);
}
