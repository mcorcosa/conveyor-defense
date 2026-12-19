import { copyFile, mkdir } from 'node:fs/promises'
import { webFiles } from './web-files.js'

const output = new URL('./dist/', import.meta.url)
await mkdir(output, { recursive: true })
for (const [name, source] of Object.entries(webFiles)) {
  await copyFile(new URL(source, import.meta.url), new URL(name, output))
}
