import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.dirname(fileURLToPath(import.meta.url));
const mime = { '.html':'text/html; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.jpg':'image/jpeg', '.png':'image/png', '.webp':'image/webp', '.woff2':'font/woff2', '.md':'text/plain; charset=utf-8', '.txt':'text/plain; charset=utf-8' };
http.createServer(async(req,res)=>{
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const name = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const resolved = path.resolve(root, '.' + name);
    if (!resolved.startsWith(root + path.sep) || !mime[path.extname(resolved)] || req.method !== 'GET') { res.writeHead(404); res.end(); return; }
    const body = await readFile(resolved);
    res.writeHead(200, {'Content-Type': mime[path.extname(resolved)], 'Cache-Control':'no-store', 'X-Robots-Tag':'noindex, nofollow', 'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'"}); res.end(body);
  } catch { res.writeHead(404);res.end('Not found'); }
}).listen(5199,'127.0.0.1',()=>console.log('Design exploration: http://127.0.0.1:5199'));
