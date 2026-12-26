// 番组计划刮削源。

// 给人看的话用 t(代码, 原文, 参数) 写，译文在 plugin.json 的 i18n 里。旧版 FYMS 没有 fyms，只显示原文。
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => [].concat(values[name]).join('、')) : fyms.t

const API = 'https://api.bgm.tv'

// 条目接口（/v0/subjects）由对方缓存着，缓存里没有时要等十几秒到一分钟，过后再取就很快。
// 这段时间里一直等也没用，超时就报错，由主程序过几分钟再试，那时多半已经有了。
const PATIENT = 30000
// 只是给别的源补资料时不值得等，换成快但没有标签的旧接口。
const IMPATIENT = 8000

definePlugin({
  metadata: {
    search: q => ({ ok: true, data: { items: find(text(q.title) || text(q.originalTitle)) } }),
    get: (q, ctx) => ({ ok: true, data: q.secondary ? quickDetails(q.id) : details(q.id, ctx.deadlineMs - Date.now() - 1000) }),
    probe: () => ({ ok: true, data: { hit: probe() } }),
  },
  test() {
    if (!probe()) throw fail('unavailable', t('probe_empty', '连上了，但搜「一定存在的动画」返回空，可能被限流或拦截'))
    return { ok: true, data: { message: t('connected', '连接正常') } }
  },
})

function probe() { return find('进击的巨人').length > 0 }

// responseGroup=large 让搜索结果带上放送日期，否则要对每条结果再查一次条目接口。
function find(keyword) {
  if (!keyword) return []
  const body = parse(request('/search/subject/' + pathEscape(keyword) + '?type=2&responseGroup=large'))
  // 没有结果时状态码是 200，正文里写 404。其他代码是真的出错，不能当成没找到。
  if (body.code && body.code !== 404) throw fail('unavailable', t('site_error', '番组计划返回错误：{reason}', { reason: text(body.error) }))
  return (body.list || []).filter(item => item.id > 0).map(toCandidate)
}

function toCandidate(item) {
  const title = plain(item.name_cn), original = plain(item.name)
  return {
    providerId: String(item.id),
    title: title || original,
    originalTitle: original,
    year: yearOf(text(item.date) || text(item.air_date)),
    popularity: Number(item.score) || 0,
    posterUrl: poster(item.images),
  }
}

function details(id, timeoutMs) {
  const body = parse(request(subjectPath(id), Math.min(timeoutMs, PATIENT)))
  return toDetails(body, body.date || '', (body.tags || []).map(tag => text(tag.name)).filter(name => name))
}

function quickDetails(id) {
  try { return details(id, IMPATIENT) } catch (e) {
    if (e.reason !== 'timeout') throw e
  }
  const body = parse(request('/subject/' + pathEscape(text(id)) + '?responseGroup=large'))
  if (body.code === 404) throw fail('not_found', t('no_entry', '番组计划没有这个条目'))
  if (body.code) throw fail('unavailable', t('site_error', '番组计划返回错误：{reason}', { reason: text(body.error) }))
  for (const key of ['name', 'name_cn', 'summary']) body[key] = plain(body[key])
  return toDetails(body, yearOf(text(body.air_date)) ? body.air_date : '', [])
}

function toDetails(body, date, genres) {
  const title = text(body.name_cn), original = text(body.name)
  const score = Number(body.rating && body.rating.score) || 0
  const image = poster(body.images)
  return {
    title: title || original,
    originalTitle: original,
    overview: text(body.summary),
    rating: score > 0 ? score : undefined,
    year: yearOf(date),
    premiered: date.length >= 4 ? date : undefined,
    posterUrls: image ? [image] : [],
    genres,
  }
}

// ---- 请求 ----

function subjectPath(id) { return '/v0/subjects/' + pathEscape(text(id)) }

function request(path, timeoutMs) {
  const agent = text(config.user_agent)
  const options = { bucket: 'api', headers: agent ? { 'User-Agent': agent } : {} }
  if (timeoutMs) options.timeoutMs = Math.floor(timeoutMs)
  const response = http.fetch(API + path, options)
  if (response.status >= 200 && response.status < 300) return response.body
  if (response.status === 404) throw fail('not_found', t('no_entry', '番组计划没有这个条目'))
  if (response.status === 429) {
    const seconds = Number(response.headers['Retry-After'])
    throw fail('rate_limited', t('slow_down', '番组计划要求降低频率'), seconds > 0 ? seconds * 1000 : 0)
  }
  throw fail('unavailable', t('bad_status', '番组计划返回 {status}', { status: response.status }))
}

function parse(content) {
  let body = null
  try { body = JSON.parse(content) } catch (e) { /* 下面统一说明 */ }
  if (!body || typeof body !== 'object') throw fail('unavailable', t('unreadable', '番组计划返回的内容看不懂，可能被拦截了'))
  return body
}

function fail(code, message, retryAfterMs) {
  const error = new Error(message)
  error.code = code
  if (retryAfterMs) error.retryAfterMs = retryAfterMs
  return error
}

// ---- 小工具 ----

// plain 还原旧接口里转义过的文字，例如片名里的「&」和引号。/v0 的接口不转义，不要用它。
const ENTITIES = { amp: '&', quot: '"', lt: '<', gt: '>', '#039': "'", '#39': "'" }
function plain(value) { return text(value).replace(/&(amp|quot|lt|gt|#0?39);/g, (_, name) => ENTITIES[name]) }

function text(value) { return typeof value === 'string' ? value.trim() : '' }

function yearOf(date) {
  const year = /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : 0
  return year > 0 ? year : undefined
}

function poster(images) { return images ? text(images.large) || text(images.common) || undefined : undefined }

// pathEscape 转义路径里的一段。encodeURIComponent 不处理这几个符号，而片名里常有「!」。
function pathEscape(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
}
