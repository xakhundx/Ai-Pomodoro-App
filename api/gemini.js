/**
 * Deprecated legacy proxy removed for security.
 * All AI Coach requests now go through the validated `/api/coach` endpoint.
 */
export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  return res.status(410).json({
    error: 'This endpoint has moved to /api/coach.',
    fallback: true,
  });
}
