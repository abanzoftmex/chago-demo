import { VERSION_LOCAL } from "../../lib/version";

/** GET /api/version: la marca de la versión publicada. Ver lib/version.js. */
export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.status(200).json({ version: VERSION_LOCAL });
}
