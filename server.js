import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { webFiles } from './web-files.js'

const port = Number(process.env.PORT || process.argv[2] || 4917)
const files = new Map(Object.entries(webFiles).map(([name, path]) => ['/' + name, path]))
files.set('/', webFiles['index.html'])

createServer(async (req, res) => {
  const file = files.get(req.url.split('?')[0])
  if (!file) return res.writeHead(404).end()
  try {
    const data = await readFile(new URL(file, import.meta.url))
    const type = file.endsWith('.html') ? 'html' : file.endsWith('.js') ? 'javascript' : file.endsWith('.css') ? 'css' : 'plain'
    res.writeHead(200, { 'Content-Type': 'text/' + type + '; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(data)
  } catch {
    res.writeHead(500).end('Could not load ' + file)
  }
}).listen(port, '127.0.0.1', () => console.log('Play at http://127.0.0.1:' + port))
