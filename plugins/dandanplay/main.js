// 弹弹play 弹幕来源。官方服务器和兼容它的服务器用同一套接口，只有地址和身份验证不同。

// 给人看的话用 t(代码, 原文, 参数) 写，译文在 plugin.json 的 i18n 里。旧版 FYMS 没有 fyms，只显示原文。
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => [].concat(values[name]).join('、')) : fyms.t

const OFFICIAL = 'https://api.dandanplay.net'
const HOUR = 3600
const compatible = () => config.source === 'server'

definePlugin({
  danmaku: {
    match: q => ({ ok: true, data: { items: match(q) } }),
    search: q => ({ ok: true, data: { items: searchWorks(q.keyword).map(toWork) } }),
    episodes: q => ({ ok: true, data: { items: listEpisodes(q.workId) } }),
    fetch: q => fetchEpisode(q.episodeId),
  },
  test,
})

// ---- 接口 ----

function fail(code, message, retryAfterMs) {
  const error = new Error(message)
  error.code = code
  if (retryAfterMs) error.retryAfterMs = retryAfterMs
  return error
}

function baseURL() {
  if (config.source !== 'server') return OFFICIAL
  return config.server_url.trim().replace(/\/+$/, '').replace(/\/api\/v2$/i, '')
}

// call 请求一个接口，返回解析好的内容。没找到时抛 not_found，其余问题用中文说明原因。
function call(path) { return parse(request(path)) }

function parse(text) {
  let body = null
  try { body = JSON.parse(text) } catch (e) { /* 下面统一说明 */ }
  if (!body || typeof body !== 'object') throw notDandan()
  // 官方服务器出错时也返回 200，原因写在正文里。
  if (body.success === false || body.errorCode) throw bodyError(body)
  return body
}

function notDandan() { return fail('unavailable', t('not_dandan', '服务器返回的不是弹弹play 接口的内容，请检查地址')) }

// request 返回响应的正文。
function request(path) {
  const plain = { Accept: 'application/json' }, headers = { ...plain }, options = { headers, bucket: 'api' }
  if (config.source !== 'server') {
    options.redirect = 'manual'
    headers['X-AppId'] = config.app_id.trim()
    headers['X-AppSecret'] = config.app_secret.trim()
  }
  let address = baseURL() + '/api/v2/' + path, response = http.fetch(address, options)
  // 官方取弹幕时会跳到加速地址。自己一跳一跳跟：密钥只发给官方接口，跳到别的域名就不带。
  for (let hop = 0; options.redirect && hop < 3 && response.status >= 300 && response.status < 400 && response.headers.Location; hop++) {
    address = url.resolve(address, response.headers.Location)
    if (!/^https:/i.test(address)) break
    response = http.fetch(address, { headers: address.startsWith(OFFICIAL + '/') ? headers : plain, redirect: 'manual' })
  }
  if (response.status !== 200) throw statusError(response)
  return response.body
}

const AUTH_ERRORS = {
  'missing authentication headers': t('no_credentials', '没有带上应用编号和密钥'),
  'invalid appid': t('bad_app_id', '应用编号不对，或应用还没有通过审核'),
  'invalid appsecret': t('bad_secret', '应用密钥不对'),
  'invalid signature': t('mismatch', '应用编号和密钥对不上'),
  'invalid timestamp': t('clock', '服务器时间不准，请校准后再试'),
}
const LIMIT_WORDS = /额度|配额|频繁|超出|超过|quota|rate.?limit|too many|exceed/i

// because 在说明后面接上服务器给的原因，没有给就不接。
function because(said, reason) { return reason ? t('because', '{said}：{reason}', { said, reason }) : said }

function statusError(response) {
  const reason = String(response.headers['X-Error-Message'] || '').trim()
  const known = AUTH_ERRORS[reason.toLowerCase()]
  if (known) return fail('auth_required', known)
  if (response.status === 404) return fail('not_found', t('not_found', '没有找到'))
  if (response.status === 429 || LIMIT_WORDS.test(reason)) {
    const seconds = Number(response.headers['Retry-After'])
    return fail('rate_limited', because(t('quota', '弹弹play 的调用次数用完了或太频繁'), reason), seconds > 0 ? seconds * 1000 : 0)
  }
  if (response.status === 401 || response.status === 403) {
    return fail('forbidden', reason ? because(t('refused', '服务器拒绝访问（{status}）', { status: response.status }), reason)
      : t('refused_guess', '服务器拒绝访问（{status}），可能是访问令牌不对，或服务器的 IP 被屏蔽', { status: response.status }))
  }
  return fail('unavailable', because(t('bad_status', '服务器返回 {status}', { status: response.status }), reason))
}

function bodyError(body) {
  const message = String(body.errorMessage || t('no_reason', '没有说明原因'))
  if (body.errorCode === 404) return fail('not_found', message)
  if (body.errorCode === 429 || LIMIT_WORDS.test(message)) return fail('rate_limited', because(t('quota', '弹弹play 的调用次数用完了或太频繁'), message))
  return fail('unavailable', t('api_error', '弹弹play 返回错误：{reason}', { reason: message }))
}

// cached 先看存储。换了来源或地址就不能再用旧的，所以地址也算进键里。存不进去不影响使用。
// 兼容的服务器只存 10 分钟，空的不存：它连不上视频网站时也说「没有」，隔久了还会忘掉编号。
function cached(kind, id, seconds, load, renew) {
  const key = kind + ':' + crypto.md5(baseURL() + '\n' + id)
  const saved = renew ? null : store.get(key)
  if (saved) return saved
  const value = load()
  if (compatible() && !value.length) return value
  try { store.set(key, value, compatible() ? 600 : seconds) } catch (e) { log('缓存没有存进去：' + e.message) }
  return value
}

// ---- 搜索和分集 ----

// searchWorks 返回 [{ id, title, type, count }]。
function searchWorks(keyword, tmdbId, movie) {
  // 接口把「片名 10」当成第 10 集。去掉那个空格，就会按片名搜。
  const text = String(keyword || '').trim().replace(/\s+(\d+)$/, '$1')
  if (!tmdbId && Array.from(text).length < 2) return []
  const query = tmdbId ? 'tmdbId=' + url.queryEscape(String(tmdbId)) + '&tmdbIdType=' + (movie ? 1 : 0) : 'anime=' + url.queryEscape(text)
  return cached('search', query, 6 * HOUR, () => orEmpty(() => call('search/episodes?' + query).animes).map(anime => ({
    id: workKey(anime),
    title: workTitle(anime),
    type: String(anime.type || ''),
    label: String(anime.typeDescription || ''),
    count: toEpisodes(anime).length,
  })))
}

// workTitle 去掉兼容的服务器附在后面的类型和来源：生万物(2025)【电视剧】from 360
function workTitle(work) {
  const title = String(work.animeTitle || '')
  return compatible() ? title.replace(/\s*from\s+\S+\s*$/i, '').replace(/【[^】]*】\s*$/, '').trim() : title
}

// orEmpty 把「没找到」变成空列表，其他错误照抛：出错不能当成没有。
function orEmpty(load) {
  try { return load() || [] } catch (e) { if (e.code === 'not_found') return []; throw e }
}

function toWork(work) {
  const year = titleYear(work.title)
  return { id: work.id, title: work.title, type: work.label || undefined, year: year || undefined, episodeCount: work.count || undefined }
}

// 兼容的服务器只记得最近搜过的作品，分集的编号也是临时排的，重启或清了缓存就变。
// 所以作品的 id 写成「编号|片名」，忘了就按片名再搜一次；分集的 id 写成「第几集|编号|片名」，取弹幕时现查。
function workKey(work) {
  return compatible() ? work.animeId + '|' + workTitle(work).replace(/[|;]/g, ' ') : String(work.animeId)
}

// loadWork 取作品和分集，找不到时抛 not_found。
function loadWork(workId) {
  const at = workId.indexOf('|')
  const path = 'bangumi/' + encodeURIComponent(at < 0 ? workId : workId.slice(0, at))
  const get = () => { const work = call(path).bangumi; if (!work) throw fail('not_found', t('no_work', '没有找到这部作品')); return work }
  try { return get() } catch (e) {
    if (at < 0 || e.code !== 'not_found') throw e
  }
  call('search/episodes?anime=' + url.queryEscape(workId.slice(at + 1).replace(/[(（]\d{4}[)）]\s*$/, '').trim()))
  return get()
}

function workEpisodes(workId, renew) {
  return cached('work', workId, 24 * HOUR, () => {
    const work = loadWork(workId)
    return toEpisodes(work).map(episode => ({
      id: compatible() ? episode.key + '|' + workId : episode.ids[0].id,
      ids: episode.ids, workId, workTitle: workTitle(work), title: episode.title, number: episode.number,
    }))
  }, renew)
}

function listEpisodes(workId) {
  return workEpisodes(String(workId)).map(({ id, workTitle, title, number }) => ({ id, workId: String(workId), workTitle, title, number }))
}

// 同一集在几个平台都有时，先用弹幕通常更多的。没列出的排在后面。
const PLATFORMS = ['qq', 'qiyi', 'youku', 'imgo', 'bilibili1']
const ANIME_PLATFORMS = ['bilibili1', 'qq', 'qiyi', 'youku', 'imgo']

// toEpisodes 返回 [{ key, ids: [{ id, rank }], title, number }]，rank 小的平台先试。兼容的服务器把各平台的分集接在一起，标题写成「【qq】 第1集」，
// 序号是一路排下来的，不能当集号。这里把同一集的合成一条，取弹幕时依次试。
function toEpisodes(work) {
  const order = /动漫|动画|番/.test(work.typeDescription || '') ? ANIME_PLATFORMS : PLATFORMS
  const rank = platform => order.includes(platform) ? order.indexOf(platform) : order.length
  const merged = new Map()
  for (const episode of work.episodes || []) {
    const tagged = compatible() && /^\s*【([^】]+)】\s*(.*)$/.exec(episode.episodeTitle || '')
    if (!tagged) {
      merged.set('i' + episode.episodeId, { title: String(episode.episodeTitle || ''), number: episodeNumber(episode), ids: [{ id: String(episode.episodeId), rank: 0 }] })
      continue
    }
    const title = tagged[2].trim()
    const found = /预告|花絮|彩蛋|加更/.test(title) ? null : /(?:^|\s)第\s*(\d+)\s*[话話集回]/.exec(title)
    const key = found ? 'n' + Number(found[1]) : 't' + title.replace(/[|;]/g, ' ')
    if (!merged.has(key)) merged.set(key, { title, number: found ? Number(found[1]) : null, ids: [] })
    merged.get(key).ids.push({ id: String(episode.episodeId), rank: rank(tagged[1]) })
  }
  return Array.from(merged, ([key, episode]) => ({
    key,
    ids: episode.ids,
    title: episode.title,
    number: episode.number,
  }))
}

// episodeNumber 只认纯数字的正片集号。C1、S1、O1 是片头片尾和特典，对不上集号，留空。
function episodeNumber(episode) {
  const text = String(episode.episodeNumber == null ? '' : episode.episodeNumber).trim()
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text)
  if (text) return null
  const found = /^第\s*(\d+)\s*[话話集回]/.exec(episode.episodeTitle || '')
  return found ? Number(found[1]) : null
}

// ---- 自动匹配 ----

const MOVIE_TYPES = ['movie', 'jpmovie', 'tmdbmovie']

// isMovie 看不出来时返回 null。兼容的服务器用中文写类型，动画电影也写成「动漫」，只有一集的就不好说。
function isMovie(work) {
  if (!work.type || work.type === 'unknown' || work.type === 'other') return null
  if (MOVIE_TYPES.includes(work.type) || compatible() && /电影|剧场/.test(work.type)) return true
  return compatible() && work.count === 1 && /动漫|动画/.test(work.type) ? null : false
}

// match 只在有把握时返回一集，拿不准就返回空，让管理员手动选：配错比没有弹幕更糟。
function match(q) {
  const movie = q.episode == null && q.season == null
  const season = q.season == null ? 1 : q.season
  if (!movie && (q.episode == null || season < 1)) return [] // 特别篇的编号各家不同
  const names = [q.title, q.originalTitle].filter(Boolean).map(normalize).filter(Boolean)
  const tmdbId = config.source !== 'server' && q.externalIds && q.externalIds.tmdb

  // TMDB 编号能确定是哪部剧，但同一编号下可能有好几季和外传。
  const linked = tmdbId ? pick(searchWorks('', tmdbId, movie), q, names, season, movie, true) : []
  const works = linked.length ? linked : pick(byTitle(q), q, names, season, movie, false)
  if (!works.length || works.length > 3) return []
  // 兼容的服务器会把同一部拆成「第2季」「第二季」两条，可以合起来依次试；不是同一部就分不清了。
  const same = works.every(work => sameWork(work, works[0]))
  if (compatible() && works.length > 1 && !same) return []

  const found = []
  for (const work of works) {
    const episodes = listEpisodes(work.id)
    const hit = movie ? mainFeature(episodes) : episodes.filter(episode => episode.number === q.episode)
    found.push(...hit)
  }
  if (same && found.length > 1 && new Set(found.map(episode => episode.workId)).size === found.length) {
    return [Object.assign({}, found[0], { id: found.map(episode => episode.id).join(';') })]
  }
  return found.length === 1 ? found : []
}

// sameWork 用在片名和季已经相同之后：还要类型和年份都相同才算同一部。
function sameWork(a, b) {
  return compatible() && a.type === b.type && titleYear(a.title) > 0 && titleYear(a.title) === titleYear(b.title)
}

function byTitle(q) {
  const works = searchWorks(q.title)
  if (works.length || !q.originalTitle || normalize(q.originalTitle) === normalize(q.title)) return works
  return searchWorks(q.originalTitle)
}

// pick 留下片名、季和类型都对得上的作品。
function pick(works, q, names, season, movie, linked) {
  const typed = works.filter(work => [movie, null].includes(isMovie(work)))
  let kept = typed.filter(work => {
    const parsed = parseTitle(work.title)
    if (movie) return linked || names.includes(parsed.name)
    if (names.includes(parsed.name)) return (parsed.season || 1) === season
    // 「片名2」这种把季数直接写在后面的。
    if (season > 1 && !parsed.season && names.some(name => parsed.name === name + season)) return true
    return linked && parsed.season === season && season > 1
  })
  // 译名不同，但 TMDB 编号下只有一部没写季数的，就是它。
  if (linked && !kept.length && season === 1) {
    const first = typed.filter(work => parseTitle(work.title).season <= 1)
    if (first.length === 1) kept = first
  }
  // 同名重拍靠年份分开。第 2 季起，库里记的是首播年份，不能拿来比。
  if (q.year && (movie || season === 1)) {
    const sameYear = kept.filter(work => titleYear(work.title) === q.year)
    if (sameYear.length) kept = sameYear
    // 各家记的年份常差一年。差得更多的是另一部；没写年份的留下。
    else if (!linked) kept = kept.filter(work => !titleYear(work.title) || Math.abs(titleYear(work.title) - q.year) <= 1)
  }
  return kept
}

// mainFeature 从电影的分集里挑正片：去掉片头、特典之后要刚好剩一个，或者有一个写明是第 1 集。
function mainFeature(episodes) {
  if (episodes.length === 1) return episodes
  const main = episodes.filter(episode => episode.number != null || !/^[A-Z]\d|特典|预告|花絮|PV|OP|ED/i.test(episode.title))
  return main.length > 1 ? main.filter(episode => episode.number === 1) : main
}

const CHINESE_DIGITS = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
const ROMAN_DIGITS = { 'Ⅱ': 2, 'Ⅲ': 3, 'Ⅳ': 4, 'Ⅴ': 5, 'II': 2, 'III': 3, 'IV': 4 }
const SEASON_PATTERNS = [
  /第\s*([一二三四五六七八九十]|\d{1,2})\s*[季期]/,
  /\bseason\s*(\d{1,2})\b/i,
  /\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i,
  /\bS(\d{1,2})\s*$/i,
  /(?:\s|(?=[ⅡⅢⅣⅤ]))(Ⅱ|Ⅲ|Ⅳ|Ⅴ|II|III|IV)\s*$/,
]

// parseTitle 把作品名拆成片名和季数，没写季数时 season 为 0。
function parseTitle(title) {
  let name = title.replace(/[(（]\s*(?:19|20)\d{2}\s*[)）]/g, ' ').trim()
  for (const pattern of SEASON_PATTERNS) {
    const found = pattern.exec(name)
    if (!found) continue
    const season = CHINESE_DIGITS[found[1]] || ROMAN_DIGITS[found[1]] || Number(found[1])
    name = name.slice(0, found.index) + ' ' + name.slice(found.index + found[0].length)
    return { name: normalize(name), season }
  }
  return { name: normalize(name), season: 0 }
}

function titleYear(title) {
  const found = /[(（]\s*((?:19|20)\d{2})\s*[)）]/.exec(title)
  return found ? Number(found[1]) : 0
}

// normalize 去掉大小写、全半角、空格和标点的差别。
function normalize(text) {
  return String(text).normalize('NFKC').toLowerCase().replace(/[\s!-\/:-@\[-`{-~·、。《》「」『』【】—…～〜・’‘“”]+/g, '')
}

// ---- 弹幕 ----

const CHUNK = 128 << 10

// episodeIds 把分集的 id 换成服务器现在的编号，见 workKey。「第2季」「第二季」合成的一条用分号隔开。
function episodeIds(id, renew) {
  if (!id.includes('|')) return [id]
  const ids = []
  let failure = null
  for (const part of id.split(';')) {
    try {
      const episode = workEpisodes(part.slice(part.indexOf('|') + 1), renew).find(item => item.id === part)
      if (episode) ids.push(...episode.ids)
    } catch (e) { failure = failure || e }
  }
  if (!ids.length) throw failure || fail('not_found', t('episode_gone', '来源那边没有这一集了'))
  return ids.sort((a, b) => a.rank - b.rank).slice(0, 4).map(item => item.id)
}

// fetchEpisode 取一集的弹幕。存着的编号服务器已经不认时，重新查一次。
function fetchEpisode(id) {
  const text = String(id)
  try { return fetchFirst(episodeIds(text, false)) } catch (e) {
    if (e.code !== 'not_found' || !text.includes('|')) throw e
  }
  return fetchFirst(episodeIds(text, true))
}

// fetchFirst 依次试同一集的各个平台，用第一个有弹幕的。
// 兼容的服务器连不上视频网站时也返回空，分不出是真没有还是出错：全空就把第一个再试一次，还是空的只记 5 分钟。
function fetchFirst(ids) {
  const tries = compatible() ? ids.concat(ids[0]) : ids
  let missing = 0
  let failure = null
  for (const each of tries) {
    try {
      const comments = fetchComments(each)
      if (comments.length) return { ok: true, data: { comments } }
    } catch (e) {
      if (e.code === 'rate_limited') throw e
      if (e.code === 'not_found') missing++
      else failure = failure || e
    }
  }
  if (failure) throw failure
  if (missing === tries.length) throw fail('not_found', t('episode_gone', '来源那边没有这一集了'))
  return Object.assign({ ok: true, data: { comments: [] } }, compatible() ? { cache: { store: 'disk', maxAgeSec: 300 } } : {})
}

function fetchComments(episodeId) {
  const text = request('comment/' + encodeURIComponent(episodeId) + '?withRelated=true')
  const head = /"comments"\s*:\s*\[/.exec(text)
  const comments = []
  if (!head) { parse(text); return comments }
  let position = head.index + head[0].length
  // 热门的一集有几万条，整份解析会超过插件的内存上限，所以一段一段来。
  while (position < text.length) {
    const chunk = nextChunk(text, position)
    for (const item of chunk.items) {
      const comment = toComment(item)
      if (comment) comments.push(comment)
    }
    if (chunk.last) break
    position = chunk.end
  }
  if (!comments.length) parse(text) // 出错时也可能带着空的列表，要把原因报出来
  return comments
}

// nextChunk 从 position 起取出一段完整的弹幕。弹幕文字里也可能有「},」，切错了解析不了，就往后找下一处。
function nextChunk(text, position) {
  for (let from = position + CHUNK; ; ) {
    const cut = from < text.length ? text.indexOf('},', from) : -1
    if (cut < 0) return { items: lastItems(text, position), last: true }
    try { return { items: JSON.parse('[' + text.slice(position, cut + 1) + ']'), end: cut + 2 } } catch (e) { from = cut + 1 }
  }
}

// lastItems 解析最后一段。数组后面可能还有别的字段，从后往前找它的结尾。
function lastItems(text, position) {
  for (let end = text.lastIndexOf(']'); end >= position; end = text.lastIndexOf(']', end - 1)) {
    try { return JSON.parse('[' + text.slice(position, end + 1)) } catch (e) { /* 不是这个括号 */ }
  }
  throw notDandan()
}

// toComment 的 p 是「时间,模式,颜色,用户」，时间按秒。读不懂的返回 null。
function toComment(comment) {
  const fields = String(comment.p || '').split(',')
  const seconds = Number(fields[0])
  if (fields.length < 3 || !(seconds >= 0) || !comment.m) return null
  return {
    timeMs: Math.round(seconds * 1000),
    mode: fields[1] === '4' ? 'bottom' : fields[1] === '5' ? 'top' : 'scroll',
    color: Number(fields[2]) || 0,
    text: String(comment.m),
  }
}

// ---- 测试连接 ----

function test() {
  // 不走缓存，每次都真的请求。
  const works = orEmpty(() => call('search/episodes?anime=' + url.queryEscape('葬送的芙莉莲')).animes)
  if (!works.length) return { ok: true, data: { message: t('connected_empty', '连接正常，但没有搜到测试用的《葬送的芙莉莲》，这个服务器可能还没有配好弹幕来源') } }
  return { ok: true, data: { message: t('connected', '连接正常，搜到 {count} 部作品', { count: works.length }) } }
}
