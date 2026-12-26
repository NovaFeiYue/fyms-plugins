// TVDB 刮削源，用第 4 版接口。先用密钥换登录令牌，令牌存着反复用。

// 给人看的话用 t(代码, 原文, 参数) 写，译文在 plugin.json 的 i18n 里。旧版 FYMS 没有 fyms，只显示原文。
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => [].concat(values[name]).join('、')) : fyms.t

const API = 'https://api4.thetvdb.com/v4'
const AGENT = 'fyms' // 不写的话，运行时默认用浏览器的
const TOKEN_SECONDS = 3600
const CHINESE = ['zho', 'zh', 'zhs', 'cmn'] // 语言代码的几种写法，排在前面的优先

definePlugin({
  metadata: {
    search: q => ({ ok: true, data: { items: search(text(q.originalTitle) || text(q.title), q.year) } }),
    get: q => ({ ok: true, data: details(text(q.id)) }),
    lookup: q => ({ ok: true, data: { id: lookup(text(q.id)) } }),
    probe: () => ({ ok: true, data: { hit: probe() } }),
  },
  test() {
    store.delete('token') // 重新登录一次，才知道现在填的密钥对不对
    if (!probe()) throw fail('unavailable', t('probe_empty', '登录成功，但搜「Breaking Bad」返回空'))
    return { ok: true, data: { message: t('connected', '连接正常，密钥可用') } }
  },
})

function probe() { return search('Breaking Bad').length > 0 }

function search(keyword, year) {
  if (!keyword) return []
  const found = call('/search?query=' + url.queryEscape(keyword) + '&type=series&limit=10' + (year ? '&year=' + year : ''))
  return (found || []).filter(item => text(item.tvdb_id) && text(item.tvdb_id) !== '0').map(item => ({
    providerId: text(item.tvdb_id),
    title: CHINESE.map(language => text((item.translations || {})[language])).find(name => name) || text(item.name),
    originalTitle: text(item.name),
    year: yearOf(item.year),
    posterUrl: text(item.image_url),
    externalIds: otherIds(item.remote_ids),
  }))
}

// lookup 用 IMDb 或 TMDB 的编号换成 TVDB 的。
function lookup(id) {
  if (!id) return ''
  const hit = (call('/search/remoteid/' + pathEscape(id)) || []).find(item => item.series && item.series.id > 0)
  return hit ? String(hit.series.id) : ''
}

function details(id) {
  if (!id) return null
  const body = call('/series/' + pathEscape(id) + '/extended?meta=translations&short=true')
  if (!body) return null
  const original = text(body.name), released = text(body.firstAired)
  const translated = chinese(body.translations || {})
  const artworks = type => texts((body.artworks || []).filter(art => art.type === type).map(art => art.image))
  const seasonPosters = {}
  for (const season of body.seasons || []) {
    if (season.number > 0 && text(season.image) && !seasonPosters[season.number]) seasonPosters[season.number] = text(season.image)
  }
  return {
    title: translated.name || original,
    originalTitle: original,
    overview: translated.overview || text(body.overview),
    year: yearOf(released.slice(0, 4)),
    premiered: released,
    posterUrls: texts([body.image]).concat(artworks(2)), // 2 是剧集海报
    backdropUrls: artworks(3),                           // 3 是剧集背景图
    seasonPosters,
    genres: names(body.genres),
    platforms: names(body.networks),
    externalIds: otherIds(body.remoteIds),
  }
}

// chinese 取中文名和简介。接口文档里译名和简介是两个列表，也见过按语言分组的写法，两种都认。
function chinese(translations) {
  const pick = (list, field) => CHINESE.map(language => text((list || []).filter(item => item.language === language).map(item => item[field])[0])).find(value => value) || ''
  const grouped = CHINESE.map(language => translations[language]).find(item => item) || {}
  return {
    name: text(grouped.name) || pick(translations.nameTranslations, 'name'),
    overview: text(grouped.overview) || pick(translations.overviewTranslations, 'overview'),
  }
}

const ID_KINDS = { imdb: 'imdb', themoviedb: 'tmdb', tmdb: 'tmdb' }

function otherIds(list) {
  const ids = {}
  for (const item of list || []) {
    const kind = ID_KINDS[text(item.sourceName).toLowerCase()]
    if (kind && text(item.id)) ids[kind] = text(item.id)
  }
  return ids
}

// ---- 请求 ----

// call 返回 data 一项。令牌过期时重新登录再试一次；没有这个条目时返回 null。
function call(path) {
  let response = get(path, savedToken() || login())
  if (response.status === 401) response = get(path, login())
  if (response.status === 404) return null
  if (response.status === 401) throw fail('auth_required', t('bad_key', 'TVDB 不认这个密钥'))
  return parse(response).data
}

function get(path, token) {
  return http.fetch(API + path, { bucket: 'api', headers: { 'User-Agent': AGENT, Authorization: 'Bearer ' + token, Accept: 'application/json' } })
}

function savedToken() {
  try { return store.get('token') } catch (e) { return null }
}

function login() {
  const body = { apikey: text(config.api_key) }
  if (text(config.pin)) body.pin = text(config.pin)
  const response = http.fetch(API + '/login', {
    method: 'POST', bucket: 'api', headers: { 'User-Agent': AGENT, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  if (response.status === 401 || response.status === 403) throw fail('auth_required', t('login_failed', '登录 TVDB 失败，请检查密钥和 PIN'))
  const token = text((parse(response).data || {}).token)
  if (!token) throw fail('unavailable', t('no_token', 'TVDB 没有返回登录令牌'))
  try { store.set('token', token, TOKEN_SECONDS) } catch (e) { log('令牌没有存进去：' + e.message) }
  return token
}

function parse(response) {
  if (response.status === 429) throw fail('rate_limited', t('slow_down', 'TVDB 要求降低频率'), Number(response.headers['Retry-After']) * 1000)
  if (response.status < 200 || response.status >= 300) throw fail('unavailable', t('bad_status', 'TVDB 返回 {status}', { status: response.status }))
  let body = null
  try { body = JSON.parse(response.body) } catch (e) { /* 下面统一说明 */ }
  if (!body || typeof body !== 'object') throw fail('unavailable', t('unreadable', 'TVDB 返回的内容看不懂'))
  return body
}

function fail(code, message, retryAfterMs) {
  const error = new Error(message)
  error.code = code
  if (retryAfterMs > 0) error.retryAfterMs = retryAfterMs
  return error
}

// ---- 小工具 ----

function text(value) { return typeof value === 'string' ? value.trim() : '' }
function texts(values) { return (values || []).map(text).filter(value => value) }
function names(items) { return texts((items || []).map(item => item.name)) }

function yearOf(value) {
  const year = /^\d+$/.test(text(value)) ? Number(text(value)) : 0
  return year > 0 ? year : undefined
}

// pathEscape 转义路径里的一段。encodeURIComponent 不处理这几个符号。
function pathEscape(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
}
