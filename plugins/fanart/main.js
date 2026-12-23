// Fanart 只提供图片，不参与识别。电影按 TMDB 编号取，剧集按 TVDB 编号取。
const API = 'https://webservice.fanart.tv/v3'
const AGENT = 'fyms' // 不写的话，运行时默认用浏览器的

definePlugin({
  metadata: {
    // Fanart 没有自己的编号，用「种类:编号」当编号，get 时再拆开。
    lookup: q => ({ ok: true, data: { id: text(q.id) ? q.kind + ':' + text(q.id) : '' } }),
    get: q => ({ ok: true, data: images(q.media, text(q.id)) }),
    search: () => ({ ok: true, data: { items: [] } }),
    probe: () => ({ ok: true, data: { hit: !!images('movie', 'tmdb:278') } }),
  },
  test() {
    if (!images('movie', 'tmdb:278')) throw fail('unavailable', '连上了，但取不到「肖申克的救赎」的图片')
    return { ok: true, data: { message: '连接正常，密钥可用' } }
  },
})

const SOURCES = {
  movie: { kind: 'tmdb', path: '/movies/', posters: 'movieposter', backdrops: 'moviebackground' },
  series: { kind: 'tvdb', path: '/tv/', posters: 'tvposter', backdrops: 'showbackground', seasons: 'seasonposter' },
}

// images 没有图片时返回 null。
function images(media, id) {
  const source = SOURCES[media]
  const at = id.indexOf(':')
  const kind = at > 0 ? id.slice(0, at).toLowerCase() : source.kind
  const number = id.slice(at + 1).trim()
  if (kind !== source.kind || !number) return null
  const body = request(source.path + pathEscape(number))
  if (!body) return null
  const seasonPosters = {}
  for (const art of (source.seasons && body[source.seasons]) || []) {
    const season = /^\d+$/.test(text(art.season)) ? Number(art.season) : 0
    if (season > 0 && text(art.url) && !seasonPosters[season]) seasonPosters[season] = text(art.url)
  }
  const posterUrls = urls(body[source.posters]), backdropUrls = urls(body[source.backdrops])
  if (!posterUrls.length && !backdropUrls.length && !Object.keys(seasonPosters).length) return null
  return { posterUrls, backdropUrls, seasonPosters, externalIds: { [kind]: number } }
}

function request(path) {
  const response = http.fetch(API + path + '?api_key=' + url.queryEscape(text(config.api_key)), { bucket: 'api', headers: { 'User-Agent': AGENT } })
  if (response.status === 404) return null
  if (response.status === 401 || response.status === 403) throw fail('auth_required', 'Fanart 不认这个密钥')
  if (response.status === 429) throw fail('rate_limited', 'Fanart 要求降低频率', Number(response.headers['Retry-After']) * 1000)
  if (response.status < 200 || response.status >= 300) throw fail('unavailable', 'Fanart 返回 ' + response.status)
  try { return JSON.parse(response.body) } catch (e) { throw fail('unavailable', 'Fanart 返回的内容看不懂') }
}

function fail(code, message, retryAfterMs) {
  const error = new Error(message)
  error.code = code
  if (retryAfterMs > 0) error.retryAfterMs = retryAfterMs
  return error
}

function text(value) { return typeof value === 'string' ? value.trim() : '' }
function urls(arts) { return (arts || []).map(art => text(art.url)).filter(value => value) }

// pathEscape 转义路径里的一段。encodeURIComponent 不处理这几个符号。
function pathEscape(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
}
