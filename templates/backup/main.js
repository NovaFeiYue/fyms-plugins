/// <reference path="../../sdk/index.d.ts" />
// 备份模板：对接一个简单的文件服务，接口见 sample/server.mjs。
// 文件由 FYMS 按这里给出的地址直接收发，内容事先已经加密，插件拿不到明文。

// 旧版 FYMS 没有 fyms，只显示原文。
/** @type {Fyms.Texts['t']} */
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => String(values[name])) : fyms.t

const NAME = /^fyms-[\w.-]+\.age$/
const PART = '.part'

definePlugin({
  'backup.target': {
    // 先传成 .part，传完核对过大小再改名，服务器上就不会有看起来完整的半份文件。
    put(q) {
      return {
        ok: true,
        data: { uploadId: String(q.size), request: { method: 'PUT', url: address(checked(q.name) + PART), headers: headers() } },
      }
    },

    putDone(q) {
      const part = checked(q.name) + PART
      const size = q.status >= 200 && q.status < 300 ? sizeOf(part) : -1
      if (String(size) !== q.uploadId) {
        discard(part)
        throw failure('unavailable', q.status ? t('upload_failed', '上传没有成功，服务器返回 {status}', { status: q.status }) : t('upload_cut', '没有传完'))
      }
      expect(call('POST', part + '?rename=' + url.queryEscape(q.name)), t('rename', '改名'))
      return { ok: true, data: { remoteId: q.name } }
    },

    list() {
      const items = files().filter(file => NAME.test(file.name))
        .map(file => ({ remoteId: file.name, name: file.name, size: file.size, modifiedAt: file.modifiedAt || 0 }))
      return { ok: true, data: { items } }
    },

    open(q) { return { ok: true, data: { request: { url: address(checked(q.remoteId)), headers: headers() } } } },

    remove(q) {
      const response = call('DELETE', checked(q.remoteId))
      if (response.status !== 404) expect(response, t('delete', '删除'))
      return { ok: true, data: null }
    },
  },

  test() {
    files()
    return { ok: true, data: { message: t('connected', '连接正常') } }
  },
})

/** @returns {{ name: string, size: number, modifiedAt?: number }[]} */
function files() {
  const response = call('GET', '')
  expect(response, t('list', '列出文件'))
  let list
  try { list = JSON.parse(response.body) } catch (e) { /* 下面统一说明 */ }
  if (!Array.isArray(list)) throw failure('invalid_config', t('not_list', '服务器返回的不是文件列表，请检查服务地址'))
  return list
}

/** @param {string} name */
function sizeOf(name) {
  const file = files().find(item => item.name === name)
  return file ? file.size : -1
}

/** @param {string} name */
function discard(name) {
  try { call('DELETE', name) } catch (e) { log('没能删掉传了一半的文件：', e.message) }
}

/** @param {string} name */
function checked(name) {
  if (!NAME.test(name)) throw failure('not_found', t('not_backup', '不是 FYMS 的备份文件'))
  return name
}

/** @param {string} path */
function address(path) { return config.server.replace(/\/+$/, '') + '/' + path }

/** @returns {Record<string, string>} */
function headers() { return config.token ? { Authorization: 'Bearer ' + config.token } : {} }

/** @param {string} method @param {string} path */
function call(method, path) { return http.fetch(address(path), { method, headers: headers() }) }

/** @param {Fyms.FetchResponse} response @param {string} doing */
function expect(response, doing) {
  if (response.status >= 200 && response.status < 300) return
  if (response.status === 401) throw failure('auth_required', t('bad_token', '访问令牌不对'))
  if (response.status === 403) throw failure('forbidden', t('refused', '{doing}被拒绝', { doing }))
  throw failure('unavailable', t('failed', '{doing}失败，服务器返回 {status}', { doing, status: response.status }))
}

/** @param {Fyms.ErrorCode} code @param {string} message */
function failure(code, message) { return Object.assign(new Error(message), { code }) }
