// WebDAV：把备份存到网盘。文件内容由主程序直接收发，这里只给出地址、改名、列目录和删除。
// 内容在交给这里之前已经加密，插件拿不到明文。

// 给人看的话用 t(代码, 原文, 参数) 写，译文在 plugin.json 的 i18n 里。旧版 FYMS 没有 fyms，只显示原文。
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => [].concat(values[name]).join('、')) : fyms.t

const NAME = /^fyms-[\w.-]+\.age$/
const PART = '.part'

// 有的网盘刚传完、刚改完名会先报 0 字节，过几秒才对。最多等这么久，还要给收尾留出时间。
const SETTLE = 30000
const SPARE = 8000

function fail(code, message) {
  const error = new Error(message)
  error.code = code
  throw error
}

function encodePath(path) {
  return path.split('/').filter((part) => part && part !== '.' && part !== '..').map(encodeURIComponent)
}

const base = String(config.url || '').replace(/[?#].*$/, '').replace(/\/+$/, '')
const folders = encodePath(String(config.directory || 'fyms'))

function folderURL(depth) {
  return [base, ...folders.slice(0, depth === undefined ? folders.length : depth)].join('/') + '/'
}

function fileURL(name) {
  return folderURL() + encodeURIComponent(name)
}

function authorization() {
  if (!config.username && !config.password) return {}
  return { Authorization: 'Basic ' + base64.encode((config.username || '') + ':' + (config.password || '')) }
}

function request(method, address, options) {
  const extra = options || {}
  const response = http.fetch(address, { method, headers: { ...authorization(), ...extra.headers }, body: extra.body, bucket: extra.bucket })
  // 主程序会跟随跳转，但跳转后 PROPFIND、MKCOL 之类会变成 GET，结果不可信。让用户直接填跳转后的地址。
  if (method !== 'GET' && plain(response.url) !== plain(address)) {
    fail('invalid_config', t('moved', '服务器把请求转到了 {url}，请把 WebDAV 地址改成转过去的那个', { url: String(response.url).replace(/[?#].*$/, '') }))
  }
  return response
}

function plain(address) {
  let text = String(address).replace(/\/+$/, '')
  try { text = decodeURIComponent(text) } catch (e) { /* 地址里本来就有 %，原样比较 */ }
  return text.toLowerCase()
}

function succeeded(status) {
  return status >= 200 && status < 300
}

// refuse 把常见的状态码说成用户能照着做的话。
function refuse(status, doing) {
  if (status >= 300 && status < 400) fail('invalid_config', t('redirected', '{doing}时服务器要求换一个地址，请把 WebDAV 地址改成跳转后的那个', { doing }))
  switch (status) {
    case 401: fail('auth_required', t('bad_login', '用户名或密码不对。多数网盘要用单独生成的应用密码，不能用登录密码'))
    case 403: fail('forbidden', t('refused', '{doing}被拒绝，没有这个目录的权限', { doing }))
    case 404: fail('invalid_config', t('no_address', '{doing}时找不到这个地址，请检查 WebDAV 地址', { doing }))
    case 405: case 501: fail('invalid_config', t('not_webdav', '服务器不支持{doing}，这个地址可能不是 WebDAV', { doing }))
    case 409: fail('invalid_config', t('no_parent', '{doing}时上级目录不存在，请检查 WebDAV 地址和目录', { doing }))
    case 413: fail('forbidden', t('too_large', '文件太大，超过了网盘允许的单个文件大小'))
    case 423: fail('unavailable', t('locked', '{doing}时文件被锁定，请稍后再试', { doing }))
    case 429: fail('rate_limited', t('too_often', '网盘说请求太频繁，请稍后再试'))
    case 507: fail('forbidden', t('full', '网盘空间不足'))
  }
  fail('unavailable', t('failed', '{doing}失败，服务器返回 {status}', { doing, status }))
}

const PROPS = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop>' +
  '<d:resourcetype/><d:getcontentlength/><d:getlastmodified/></d:prop></d:propfind>'

function propfind(address, depth, bucket) {
  return request('PROPFIND', address, { headers: { Depth: depth, 'Content-Type': 'application/xml; charset=utf-8' }, body: PROPS, bucket })
}

// parseList 读 PROPFIND 的结果。主程序只有 HTML 解析：先去掉标签前缀（D:href → href），
// 再把 <a/> 写成 <a></a>，否则 HTML 会把后面的内容都算成它的下级。
function parseList(xml) {
  const text = String(xml)
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner) => inner.replace(/&/g, '&amp;').replace(/</g, '&lt;'))
    .replace(/<(\/?)[A-Za-z_][\w.-]*:/g, '<$1')
    .replace(/<([A-Za-z_][\w.-]*)((?:\s[^<>]*?)?)\/>/g, '<$1$2></$1>')
  return html.parse(text).find('response').map((node) => {
    const href = node.first('href')
    const entry = { name: lastSegment(href ? href.text() : ''), folder: false, size: null, modifiedAt: 0 }
    for (const group of node.find('propstat')) {
      const status = group.first('status')
      if (status && !/\s2\d\d(\s|$)/.test(status.text())) continue
      if (group.first('resourcetype collection')) entry.folder = true
      const size = group.first('getcontentlength')
      if (size && /^\d+$/.test(size.text())) entry.size = Number(size.text())
      const modified = group.first('getlastmodified')
      if (modified) entry.modifiedAt = Date.parse(modified.text()) || 0
    }
    return entry
  })
}

function lastSegment(href) {
  const segment = href.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop()
  try { return decodeURIComponent(segment) } catch (e) { return segment }
}

function ensureFolder() {
  const found = propfind(folderURL(), '0')
  if (found.status === 207) return
  if (found.status !== 404 && found.status !== 409) refuse(found.status, t('do_look', '查看目录'))
  for (let depth = 1; depth <= folders.length; depth++) {
    const made = request('MKCOL', folderURL(depth))
    // 405：已经有了。有的服务器对已有的目录返回别的状态，最后统一再看一次目录在不在。
    if (made.status === 401 || made.status === 403 || made.status === 507) refuse(made.status, t('do_create', '建目录'))
  }
  const again = propfind(folderURL(), '0')
  if (again.status !== 207) refuse(again.status, t('do_create', '建目录'))
}

// sizeOf 返回远端文件的大小，服务器没有给出时为 null。
function sizeOf(name, bucket) {
  const found = propfind(fileURL(name), '0', bucket)
  if (found.status === 404) fail('unavailable', t('vanished', '上传后在网盘上找不到文件，请稍后再试'))
  if (found.status !== 207) refuse(found.status, t('do_verify', '核对文件'))
  const entry = parseList(found.body)[0]
  return entry ? entry.size : null
}

// settled 反复看一个地方，直到大小不是 0，或过了 until。插件里不能自己计时，隔多久看一次由清单里的限速桶 settle 管。
function settled(look, until) {
  let size = look()
  while (size === 0 && Date.now() < until) size = look('settle')
  return size
}

function discard(name) {
  try { request('DELETE', fileURL(name)) } catch (e) { log('没能删掉传了一半的文件：', e.message) }
}

function checked(remoteId) {
  if (!NAME.test(remoteId)) fail('not_found', t('not_backup', '不是 FYMS 的备份文件'))
  return remoteId
}

const target = {
  // 先传成 .part，传完核对过大小再改名，网盘上不会留下看起来完整的半份文件。
  put(q) {
    checked(q.name)
    ensureFolder()
    return {
      ok: true,
      data: {
        uploadId: String(q.size),
        request: {
          method: 'PUT', url: fileURL(q.name + PART),
          headers: { ...authorization(), 'Content-Type': 'application/octet-stream' },
        },
      },
    }
  },

  putDone(q, ctx) {
    const until = Math.min(Date.now() + SETTLE, ctx.deadlineMs - SPARE)
    const part = checked(q.name) + PART
    if (!succeeded(q.status)) {
      discard(part)
      if (!q.status) fail('unavailable', t('cut', '没有传完'))
      refuse(q.status, t('do_upload', '上传'))
    }
    const size = settled((bucket) => sizeOf(part, bucket), until)
    if (size !== null && String(size) !== q.uploadId) {
      discard(part)
      fail('unavailable', t('part_size', '传上去的文件不完整：{size} 字节，应为 {expected} 字节', { size, expected: q.uploadId }))
    }
    const moved = request('MOVE', fileURL(part), { headers: { Destination: fileURL(q.name), Overwrite: 'T' } })
    if (!succeeded(moved.status)) {
      discard(part)
      refuse(moved.status, t('do_rename', '改名'))
    }
    // 有的网盘改名说成功，留下的却是空文件。等过了大小仍不对就算失败，旧备份才不会被它顶掉。
    // 暂时还看不到、或没给大小的不算错：有的网盘要过几秒才列得出来，FYMS 清理旧备份前会再核对。
    const kept = settled((bucket) => {
      const found = propfind(fileURL(q.name), '0', bucket), entry = found.status === 207 ? parseList(found.body)[0] : null
      return entry ? entry.size : null
    }, until)
    if (kept !== null && String(kept) !== q.uploadId) {
      discard(q.name)
      fail('unavailable', t('final_size', '改名以后文件不完整：{size} 字节，应为 {expected} 字节', { size: kept, expected: q.uploadId }))
    }
    return { ok: true, data: { remoteId: q.name } }
  },

  list() {
    const found = propfind(folderURL(), '1')
    if (found.status === 404) return { ok: true, data: { items: [] } } // 还没有备份过
    if (found.status !== 207) refuse(found.status, t('do_list', '列目录'))
    // 空文件不是备份，不列出来，否则会占掉一个保留的位置。没给大小的写 0，表示不知道。
    const items = parseList(found.body).filter((entry) => !entry.folder && NAME.test(entry.name) && entry.size !== 0)
      .map((entry) => ({ remoteId: entry.name, name: entry.name, size: entry.size || 0, modifiedAt: entry.modifiedAt }))
    return { ok: true, data: { items } }
  },

  open(q) {
    return { ok: true, data: { request: { method: 'GET', url: fileURL(checked(q.remoteId)), headers: authorization() } } }
  },

  remove(q) {
    const removed = request('DELETE', fileURL(checked(q.remoteId)))
    if (!succeeded(removed.status) && removed.status !== 404) refuse(removed.status, t('do_delete', '删除'))
    return { ok: true, data: null }
  },
}

// test 是插件页的「测试连接」：建目录、写一个小文件、读回比对、删除，备份要用的权限都试一遍。
function test(q, ctx) {
  ensureFolder()
  const name = 'fyms-test-' + ctx.callId.replace(/[^\w-]/g, '') + '.txt'
  const content = 'FYMS 测试文件，可以删除'
  const written = request('PUT', fileURL(name), { headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: content })
  if (!succeeded(written.status)) refuse(written.status, t('do_write', '写文件'))
  const read = request('GET', fileURL(name))
  const removed = request('DELETE', fileURL(name))
  if (!succeeded(read.status)) refuse(read.status, t('do_read', '读文件'))
  if (read.body !== content) fail('unavailable', t('unequal', '写进去的文件读回来不一样，这个地址存不了备份'))
  if (!succeeded(removed.status)) refuse(removed.status, t('do_remove', '删除文件'))
  return { ok: true, data: { message: t('connected', '连接正常，可以读写') } }
}

definePlugin({ 'backup.target': target, test })
