// 短剧 JSON 接口。站点地址由 FYMS 选好传进来，这里只管对这一个地址怎么请求、怎么解析。
//
// 站点出的任何问题都要报成 unavailable：FYMS 会换下一个镜像，也不会因此暂停这个站点。
// 只有对方明确说没有时才报 missing，否则片目会被当成已下架。

// 给人看的话用 t(代码, 原文, 参数) 写，译文在 plugin.json 的 i18n 里。旧版 FYMS 没有 fyms，只显示原文。
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => [].concat(values[name]).join('、')) : fyms.t

const PAGE_SIZE = 20
const MAX_EPISODES = 5000
const LINES = [
  { key: 'main', name: '标准', codec: 'h264' },
  { key: 'hevc', name: 'HEVC', codec: 'hevc' },
]

function failure(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}
const broken = (message) => failure('unavailable', message)

// ---- 取值 ----

// 文字和数字之外的类型说明返回的不是这个接口的内容，整份都不可信。
function text(value) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw broken(t('bad_type', '接口返回的字段类型不对'))
  return value
}

// 大于 0 的整数，返回去掉前导零的数字文字；不是时返回空。
function positive(value) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string' && typeof value !== 'number') throw broken(t('bad_type', '接口返回的字段类型不对'))
  const digits = String(value)
  if (!/^\d+$/.test(digits)) return ''
  const number = digits.replace(/^0+/, '')
  // 超过 64 位整数的当作没有
  return number.length < 19 || number.length === 19 && number <= '9223372036854775807' ? number : ''
}

// 编号可能超过 JS 能精确表示的范围，解析之前先给长数字加上引号。
function parseJSON(body) {
  let source = body
  if (/\d{16}/.test(source)) {
    source = source.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (token) => /^\d{16,}$/.test(token) ? '"' + token + '"' : token)
  }
  try {
    return JSON.parse(source)
  } catch (e) {
    throw broken(t('not_json', '接口返回的不是 JSON'))
  }
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

function object(value) {
  if (value === undefined || value === null) return {}
  if (!isObject(value)) throw broken(t('bad_shape', '接口返回的格式不对'))
  return value
}

function list(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw broken(t('bad_shape', '接口返回的格式不对'))
  return value.map(object)
}

// 能用的网址原样返回，否则为空。
function address(value) {
  const locator = text(value).trim()
  return /^https?:\/\/[^\/?#@\s]+(?:[\/?#]|$)/i.test(locator) ? locator : ''
}

function yearOf(value) {
  const at = text(value)
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(at.split('T')[0]) || /^(\d{4})-(\d{2})-(\d{2}) ([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:[.,]\d+)?$/.exec(at)
  if (!day) return null
  const [year, month, date] = [Number(day[1]), Number(day[2]), Number(day[3])]
  const leap = year % 4 === 0 && year % 100 !== 0 || year % 400 === 0
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return month >= 1 && month <= 12 && date >= 1 && date <= days[month - 1] ? year : null
}

// ---- 请求 ----

function query(values) {
  return '?' + Object.keys(values).sort().map((key) => key + '=' + url.queryEscape(String(values[key]))).join('&')
}

// 返回 { status, data }。接口有的套一层 { status, msg, data }，有的直接给内容。
function request(site, method, path, wrapped) {
  const headers = { Accept: 'application/json', 'User-Agent': site.userAgent }
  if (site.referer) headers.Referer = site.referer
  const options = { method, headers }
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json'
    options.body = '{}'
  }
  const response = http.fetch(site.endpoint + path, options)
  if (response.status === 204) return { status: 204, data: null, url: response.url }
  if (response.status < 200 || response.status >= 300) {
    const gone = response.status === 404 || response.status === 410
    const error = failure(gone ? 'not_found' : 'unavailable', 'HTTP ' + response.status)
    error.status = response.status
    throw error
  }
  const body = parseJSON(response.body)
  if (body !== null && !isObject(body)) throw broken(t('bad_shape', '接口返回的格式不对'))
  const status = body === null ? null : body.status
  if (status === undefined || status === null) {
    if (wrapped) throw broken(t('bad_shape', '接口返回的格式不对'))
    return { status: response.status, data: body, url: response.url }
  }
  if (status !== 1) {
    if (!Number.isInteger(status)) throw broken(t('bad_shape', '接口返回的格式不对'))
    throw broken(text(body.msg).trim() || t('api_failed', '接口返回失败'))
  }
  return { status: response.status, data: body.data, url: response.url }
}

// ---- 解析 ----

const episodeCount = (video) => Math.min(Number(positive(video.episode_count) || positive(video.total_episodes) || 0), MAX_EPISODES)

// 没有编号的返回 null。
function title(video, category) {
  const id = positive(video.id) || positive(video.video_id)
  const fields = { name: text(video.title).trim(), summary: text(video.description).trim() || text(video.desc).trim(), year: yearOf(video.created_at), cover: address(video.cover), count: episodeCount(video) }
  if (!id) return null
  const item = { externalId: id, name: fields.name || '作品 ' + id, kind: 'series', summary: fields.summary }
  if (category) {
    item.categoryId = category.id
    item.categoryName = category.name
  }
  if (fields.year !== null) item.year = fields.year
  if (fields.count > 0) {
    item.episodeCount = fields.count
    item.seasonCount = 1
  }
  if (/^https:/i.test(fields.cover)) item.poster = { url: fields.cover }
  return item
}

function playables(video) {
  const found = new Map()
  for (const episode of list(video.episodes)) {
    const [digits, name] = [positive(episode.ep_num), text(episode.title).trim()]
    const number = Number(digits)
    if (!digits || number > 2147483647 || found.has(number) || found.size === MAX_EPISODES) continue
    found.set(number, name)
  }
  if (found.size === 0) {
    for (let number = 1; number <= episodeCount(video); number++) found.set(number, '')
  }
  return [...found.keys()].sort((a, b) => a - b)
    .map((number) => ({ key: 'e' + number, name: found.get(number) || '第 ' + number + ' 集', lines: LINES }))
}

function variants(value) {
  const data = object(value)
  const streams = object(data.streams)
  const found = {
    main: address(data.video_url) || address(streams.main),
    hevc: address(data.video_url_hevc) || address(streams.hevc),
  }
  return LINES.filter((line) => found[line.key]).map((line) => ({ ...line, url: found[line.key] }))
}

definePlugin({
  test() {
    return { ok: true, data: { message: t('ready', '插件正常。站点能不能用，到「在线媒体」里逐个检测') } }
  },

  source: {
    // 只认完整的目录接口。跳到别处的地址不算可用，免得把域名停放页当成站点。
    check(q) {
      const { data, url: final } = request(q.site, 'GET', '/api/videos' + query({ page: 1, size: 1 }), true)
      const items = list(object(data).items)
      return { ok: true, data: { ok: final.startsWith(q.site.endpoint + '/api/videos') && items.length > 0 && items.every((video) => title(video)) } }
    },

    list(q) {
      let [path, category] = ['/api/videos', null]
      const values = { page: q.page, size: PAGE_SIZE }
      if (q.category) {
        const known = q.site.categories.find((entry) => entry.id === q.category)
        if (!known || q.keyword) throw failure('invalid_config', t('no_category', '站点没有这个分类'))
        // 「全站」分类就是不分类
        if (!known.aggregate) {
          category = known
          path += '/category/' + known.id
        }
      }
      if (q.keyword) {
        path = '/api/search'
        values.q = q.keyword
        values.type = 'video'
      }
      const data = object(request(q.site, 'GET', path + query(values)).data)
      if (data.items === undefined || data.items === null) throw broken(t('no_list', '接口没有返回片目列表'))
      const pagination = object(data.pagination)
      return {
        ok: true, data: {
          items: list(data.items).map((video) => title(video, category)).filter(Boolean),
          page: Number(positive(pagination.page)) || q.page,
          pageCount: Number(positive(pagination.pages)),
          total: Number(positive(pagination.total)),
        },
      }
    },

    detail(q) {
      if (!positive(q.id)) throw failure('invalid_config', t('bad_title', '片目编号不对'))
      const { data } = request(q.site, 'GET', '/api/videos/' + q.id)
      if (data === null) return { ok: true, data: { state: 'missing' } }
      let item, episodes
      try {
        if (!isObject(data)) return { ok: true, data: { state: 'empty' } }
        item = title(data)
        episodes = playables(data)
      } catch (e) {
        // 有内容却读不懂：说不清片目还在不在，按没给内容处理
        return { ok: true, data: { state: 'empty' } }
      }
      if (!item) return { ok: true, data: { state: 'empty' } }
      if (item.externalId !== q.id) return { ok: true, data: { state: 'missing' } }
      return { ok: true, data: { state: episodes.length ? 'ok' : 'empty', item, playables: episodes } }
    },

    // 地址有时效，每次播放都现取。新接口没有这一集时再问旧接口。
    resolve(q) {
      const episode = /^(?:s\d+)?e(\d+)$/.exec(q.episode)
      const number = episode && positive(episode[1])
      if (!positive(q.id) || !number) throw failure('invalid_config', t('bad_episode', '片目或分集编号不对'))
      const path = '/api/videos/' + q.id
      let found = []
      try {
        found = variants(request(q.site, 'POST', path + '/episodes/' + number + '/playback').data)
      } catch (e) {
        if (e.status !== 404 && e.status !== 405) throw e
      }
      if (!found.length) found = variants(request(q.site, 'GET', path + '/play' + query({ ep: number, page_texts: 0 })).data)
      return { ok: true, data: { variants: found } }
    },
  },
})
