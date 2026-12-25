// Serves the lone-arrow repo at / (read only) and this folder at /clip/.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
export const REPO = process.env.LONE_ARROW || join(process.env.HOME, 'htdocs/lone-arrow');
const here = dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
export async function serve() {
  const server = createServer(async (req, res) => {
    try {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const [base, rel] = p.startsWith('/clip/') ? [here, p.slice(6)] : [REPO, p];
      const file = normalize(join(base, rel));
      if (!file.startsWith(base + sep)) { res.writeHead(403).end(); return; }
      const body = await readFile(file); // before the 200, or a missing file can't be a 404
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}
