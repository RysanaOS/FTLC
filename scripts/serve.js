import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const types = { html: 'text/html', css: 'text/css', js: 'text/javascript',
  c: 'text/plain', cpp: 'text/plain', svg: 'image/svg+xml' };
const allowed = /^\/(index\.html|playground\/(app\.js|worker\.js|style\.css|ray\.svg)|src\/[a-z]+\.js|examples\/[a-z]+\.(c|cpp))$/;
const port = Number(process.env.PORT || 4173);

createServer(async (request, response) => {
  const path = request.url === '/' ? '/index.html' : request.url;
  if (!allowed.test(path)) return response.writeHead(404).end();
  try {
    const file = await readFile(new URL('..' + path, import.meta.url));
    response.writeHead(200, { 'Content-Type': types[path.split('.').at(-1)] + '; charset=utf-8',
      'Cache-Control': 'no-store' });
    response.end(file);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log('Raycc at http://127.0.0.1:' + port));
