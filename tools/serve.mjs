import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.png': 'image/png', '.md': 'text/plain', '.txt': 'text/plain'
};

export async function serve(directory, port = 0) {
  const root = await realpath(directory);
  const server = createServer(async (request, response) => {
    try {
      let path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (path === '/' && root === project) {
        response.writeHead(302, { Location: '/examples/' }).end();
        return;
      }
      if (path.endsWith('/')) path += 'index.html';
      const type = types[extname(path)];
      if (!type || /[\\:]|\/\.|\/node_modules\//i.test(path)) throw Error();
      const file = await realpath(resolve(root, '.' + path));
      if (!file.startsWith(root + sep)) throw Error();
      const data = await readFile(file);
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : data);
    } catch {
      response.writeHead(404).end();
    }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return { server, baseURL: 'http://127.0.0.1:' + server.address().port };
}

export const project = fileURLToPath(new URL('../', import.meta.url)).slice(0, -1);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { baseURL } = await serve(process.argv[2] || project, Number(process.env.PORT || 8096));
  console.log('Serving ' + baseURL + '/');
}
