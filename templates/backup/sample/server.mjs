// 试跑备份模板用的文件服务，只监听本机，不要用在别的地方。运行：node server.mjs [端口] [存放目录]
import { createServer } from 'node:http'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'

const port = Number(process.argv[2] || 8000)
const folder = process.argv[3] || 'files'
const NAME = /^[\w-][\w.-]*$/
await mkdir(folder, { recursive: true })

createServer(async (request, response) => {
  const address = new URL(request.url, 'http://localhost')
  const name = address.pathname.slice(1)
  const target = address.searchParams.get('rename')
  const reply = (status, body = '') => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(body) }
  try {
    if (request.method === 'GET' && !name) {
      const files = await Promise.all((await readdir(folder)).map(async (file) => {
        const info = await stat(join(folder, file))
        return { name: file, size: info.size, modifiedAt: Math.round(info.mtimeMs) }
      }))
      return reply(200, JSON.stringify(files))
    }
    if (!NAME.test(name) || (target && !NAME.test(target))) return reply(400)
    if (request.method === 'GET') {
      const { size } = await stat(join(folder, name))
      response.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': size })
      return await pipeline(createReadStream(join(folder, name)), response)
    }
    if (request.method === 'PUT') await pipeline(request, createWriteStream(join(folder, name)))
    else if (request.method === 'POST' && target) await rename(join(folder, name), join(folder, target))
    else if (request.method === 'DELETE') await rm(join(folder, name))
    else return reply(405)
    reply(204)
  } catch (error) {
    reply(error.code === 'ENOENT' ? 404 : 500)
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
