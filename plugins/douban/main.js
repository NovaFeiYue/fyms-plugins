// 豆瓣刮削源。三种请求方式按设置里的顺序试，一种被拒绝或没有额度就换下一种：
//   rexxar   手机网页的接口，结果最全，但连续约 20 次就会被拒绝，十几分钟才恢复
//   suggest  网页的搜索建议，轻量，只匹配开头；被限流时悄悄返回空列表
//   frodo    安卓客户端的接口，要用户自己填编号和密钥

// 给人看的话用 t(代码, 原文, 参数) 写，译文在 plugin.json 的 i18n 里。旧版 FYMS 没有 fyms，只显示原文。
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => [].concat(values[name]).join('、')) : fyms.t

const WEB = 'https://movie.douban.com'
const REXXAR = 'https://m.douban.com/rexxar/api/v2'
const FRODO = 'https://frodo.douban.com'

const MOBILE_AGENT = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const FRODO_AGENT = 'api-client/1 com.douban.frodo/7.22.0 Android/29 product/Pixel vendor/Google model/Pixel brand/Google rom/android network/wifi'

const MINUTE = 60 * 1000
const COOL_BASE = 10 * MINUTE
const COOL_MAX = 60 * MINUTE

// 取详情时主接口只差这么久就有额度的，等一等再问，不换成没有简介的后备。
const NEARLY = MINUTE / 10

// 搜索建议连续几次为空，就用一部一定有的片问一次，看是不是被悄悄限流了。
const SUSPICIOUS_EMPTIES = 5
const KNOWN_TITLE = '肖申克的救赎'

// 记住最近搜到的片子，见 keepFound。分开存成很多格，几部同时搜索时才不会互相盖掉。
const FOUND_SLOTS = 64
const FOUND_PER_SLOT = 6
const FOUND_PER_SEARCH = 5

definePlugin({
  metadata: {
    search: (q, ctx) => search(q, ctx),
    get: details,
    probe: (q, ctx) => ({ ok: true, data: { hit: probe(ctx) } }),
    status: () => ({ ok: true, data: { methods: methodOrder().map(methodStatus) } }),
  },
  test(q, ctx) {
    if (!probe(ctx)) throw fail('unavailable', t('probe_empty', '连上了，但搜「肖申克的救赎」返回空，可能被限流或拦截'))
    return { ok: true, data: { message: t('connected', '连接正常') } }
  },
})

function probe(ctx) { return search({ media: 'movie', title: KNOWN_TITLE }, ctx).data.items.length > 0 }

// ---- 搜索和详情 ----

const SEARCHERS = { rexxar: rexxarSearch, frodo: frodoSearch, suggest: suggestSearch }
const READERS = { rexxar: rexxarDetails, frodo: frodoDetails }

function search(q, ctx) {
  const keyword = text(q.title) || text(q.originalTitle)
  if (!keyword) return { ok: true, data: { items: [] } }
  const round = newRound(q, ctx)
  // 补资料只用轻的那种，另外两种的额度留给识别。
  for (const method of round.secondary ? ['suggest'] : methodOrder()) {
    const found = round.use(method, method, () => SEARCHERS[method](keyword, round))
    if (!found) {
      round.missedMain = round.missedMain || method !== 'suggest'
      continue
    }
    // suggest 只匹配开头，没找到不一定真没有：主方式没用上时请主程序稍后再试。
    const degraded = round.missedMain && method === 'suggest' && !round.secondary
    return { ok: true, degraded, data: { items: found.filter(item => ofKind(item, q.media)).map(withoutKind) } }
  }
  throw round.failure()
}

// 类型不明的留下，由主程序判断。
function ofKind(item, media) { return !item.kind || item.kind === (media === 'movie' ? 'movie' : 'tv') }
function withoutKind(item) {
  const { kind, ...rest } = item
  return rest
}

function details(q, ctx) {
  const id = text(q.id)
  if (!id) return { ok: true, data: null }
  const round = newRound(q, ctx)
  round.waitNearly = true
  const kind = q.media === 'series' ? 'tv' : 'movie'
  const steps = round.secondary ? [] : methodOrder().filter(method => READERS[method])
    .map(method => [method, method, () => READERS[method](kind, id, round)])
  steps.push(['suggest', 'suggest', () => abstractDetails(id, round)])
  // 网页常要求验证，搜索建议却还是好的，所以网页单独记冷却，只共用额度。
  steps.push(['page', 'suggest', () => pageDetails(id, round)])
  for (const [method, bucket, read] of steps) {
    const found = round.use(method, bucket, read)
    // 网页的接口不给又名。主方式没用上时说明一声，主程序才不会拿它当成核对过别名。
    if (found && found.title) return { ok: true, degraded: round.missedMain && !READERS[method], data: found }
    if (!found && READERS[method]) round.missedMain = true
  }
  if (round.asked && !round.error && !round.waits.length) return { ok: true, data: null }
  throw round.failure()
}

// ---- 一次调用里怎么换方式 ----

function newRound(q, ctx) {
  const secondary = !!q.secondary
  const patience = ctx.purpose === 'interactive' ? 8000 : 12000
  return {
    secondary, missedMain: false, bucket: '', waitNearly: false,
    asked: false, // 有方式正常回答过
    waits: [],    // 没有额度的，还要等多久
    resumes: [],  // 冷却中的，什么时候恢复
    error: null,

    // use 用一种方式问一次。这种方式现在用不了时返回 undefined，原因记下来，由 failure 汇总。
    use(method, bucket, ask) {
      const until = coolingUntil(method)
      if (until) { this.resumes.push(until); return undefined }
      this.bucket = bucket
      try {
        const answer = ask()
        this.asked = true
        recovered(method)
        return answer
      } catch (e) {
        if (e.refused) this.resumes.push(cool(method, e.message))
        else if (e.code === 'rate_limited') this.waits.push(e.retryAfterMs || 1000)
        else this.error = e
        return undefined
      }
    },

    // failure 说明为什么一种方式都没成。只有对方真的拒绝了全部方式，才让主程序暂停这个源。
    failure() {
      if (this.error) return this.error
      const waits = this.waits.concat(this.resumes.map(until => Math.max(until - Date.now(), 1000)))
      const allRefused = !this.waits.length && this.resumes.length > 0
      const error = fail('rate_limited', allRefused ? t('all_cooling', '豆瓣暂时拒绝访问，各种请求方式都在冷却') : t('quota', '豆瓣的请求额度用完了，稍后再试'))
      error.retryAfterMs = waits.length ? Math.min(...waits) : 1000
      // 补资料时绝不暂停这个源，否则识别也跟着停。
      error.notAsked = !allRefused || this.secondary
      return error
    },

    // ask 在取详情时多一步：搜索刚用过主接口，两次之间要隔 5 秒，这时等几秒就好。
    ask(address, options) {
      try { return http.fetch(address, options) } catch (e) {
        const nearly = this.waitNearly && !options.wait && e.code === 'rate_limited' && e.retryAfterMs <= NEARLY
        if (!nearly || ctx.deadlineMs - Date.now() < e.retryAfterMs + 3000) throw e
        return http.fetch(address, { ...options, wait: true })
      }
    },

    // fetch 发一个请求，返回正文。被拒绝时抛出的错误带 refused。
    fetch(address, headers) {
      const left = ctx.deadlineMs - Date.now() - 500
      if (left < 500) throw fail('unavailable', t('too_slow', '豆瓣回应太慢，时间用完了'))
      const response = this.ask(address, {
        headers, bucket: this.bucket, timeoutMs: Math.min(patience, left),
        // 只有识别时的搜索建议值得排队等额度，其余没有额度就换一种。
        wait: this.bucket === 'suggest' && !secondary,
      })
      count(this.bucket)
      const body = response.body
      const ok = response.status >= 200 && response.status < 300
      if (response.url.startsWith('https://sec.douban.com/') || !ok && isRefusal(response.status, body)) {
        count(this.bucket, true)
        throw refusal(t('refused', '豆瓣拒绝了请求（{status}）', { status: response.status }))
      }
      if (!ok) throw fail('unavailable', t('bad_status', '豆瓣返回 {status}', { status: response.status }))
      return body
    },
  }
}

function isRefusal(status, body) {
  return status === 403 || status === 429 || body.includes('need_login') || body.includes('sec.douban.com')
}

// ---- 每种方式的冷却 ----
// 存在 store 里：每次调用的环境都是新的，进程空闲会退出，重启以后也要记得。

function readCooling(method) {
  try { return store.get('cool:' + method) || { until: 0, level: 0 } } catch (e) {
    // 读不到时当作在冷却：多问几次就可能被封，少问几次没有坏处。
    return { until: Date.now() + MINUTE, level: 0, error: t('no_cooldown', '冷却记录读不出来') }
  }
}

function coolingUntil(method) {
  const until = readCooling(method).until
  return until > Date.now() ? until : 0
}

// cool 让一种方式停一会儿，返回恢复的时间。同时发出去的几个请求会一起被拒绝，只算一次。
function cool(method, reason) {
  const now = readCooling(method)
  if (now.until > Date.now()) return now.until
  const until = Date.now() + Math.min(COOL_BASE * 2 ** now.level, COOL_MAX)
  save('cool:' + method, { until, level: Math.min(now.level + 1, 4), error: reason })
  return until
}

function recovered(method) {
  const now = readCooling(method)
  if (now.level > 0 && now.until <= Date.now()) save('cool:' + method, { ...now, level: 0 })
}

function methodStatus(name) {
  const { until, error } = readCooling(name)
  return { name, coolUntil: until > Date.now() ? until : undefined, lastError: error }
}

function save(key, value) {
  try { store.set(key, value) } catch (e) { log('没有存进去：' + key + '，' + e.message) }
}

// count 数各方式的请求，每小时写一行日志。几个调用同时写会少记几次，看趋势够用。
function count(bucket, refused) {
  try {
    const hour = Math.floor(Date.now() / (60 * MINUTE))
    let stats = store.get('stats')
    if (stats && stats.hour !== hour) {
      log('上一小时的请求：' + Object.keys(stats.asked).map(name => name + ' ' + stats.asked[name] + ' 次，被拒绝 ' + (stats.refused[name] || 0) + ' 次').join('；'))
      stats = null
    }
    stats = stats || { hour, asked: {}, refused: {} }
    const group = refused ? stats.refused : stats.asked
    group[bucket] = (group[bucket] || 0) + 1
    store.set('stats', stats)
  } catch (e) { /* 数不上不影响刮削 */ }
}

// methodOrder 去掉重复的、不认识的和没填密钥的；一种都不剩时用默认的。
function methodOrder() {
  const frodo = !!(text(config.frodo_apikey) && text(config.frodo_secret))
  const order = []
  for (const line of [].concat(config.methods || []).join(',').split(/[\s,，]+/)) {
    const name = line.toLowerCase()
    if (SEARCHERS[name] && !order.includes(name) && (name !== 'frodo' || frodo)) order.push(name)
  }
  if (order.length) return order
  return frodo ? ['frodo', 'rexxar', 'suggest'] : ['rexxar', 'suggest']
}

// ---- 手机网页和客户端的接口，返回的结构相同 ----

function rexxarFetch(path, round) {
  return parse(round.fetch(REXXAR + path, withCookie({
    'User-Agent': MOBILE_AGENT, Referer: 'https://m.douban.com/movie/', Accept: 'application/json', 'Accept-Language': 'zh-CN,zh;q=0.9',
  })))
}

function rexxarSearch(keyword, round) {
  const body = rexxarFetch('/search/subjects?count=10&q=' + url.queryEscape(keyword) + '&type=movie', round)
  return found(body.subjects && body.subjects.items)
}

function rexxarDetails(kind, id, round) { return toDetails(rexxarFetch('/' + kind + '/' + pathEscape(id), round)) }

function frodoFetch(path, query, round) {
  const now = String(Math.floor(Date.now() / 1000))
  const signed = crypto.hmac('sha1', text(config.frodo_secret), 'GET&' + url.queryEscape(path) + '&' + now, 'base64')
  const all = { _sig: signed, _ts: now, apikey: text(config.frodo_apikey), os_rom: 'android', ...query }
  const search = Object.keys(all).sort().map(key => key + '=' + url.queryEscape(all[key])).join('&')
  return parse(round.fetch(FRODO + path + '?' + search, { 'User-Agent': FRODO_AGENT }))
}

function frodoSearch(keyword, round) { return found(frodoFetch('/api/v2/search/movie', { q: keyword, count: '10' }, round).items) }

function found(items) {
  keepFound((items || []).filter(isTitle).map(({ target }) => ({
    id: text(target.id), title: text(target.title), poster: largePoster(target.cover_url),
    // 形如「中国台湾 美国 / 剧情 武侠 / 李安 / 周润发」。
    countries: texts(text(target.card_subtitle).split(' / ')[0].split(' ')),
  })))
  return toCandidates(items)
}

function frodoDetails(kind, id, round) { return toDetails(frodoFetch('/api/v2/' + kind + '/' + pathEscape(id), {}, round)) }

// 搜索结果里还夹着片单和榜单，不要。
function isTitle(item) { return (item.target_type === 'movie' || item.target_type === 'tv') && !!text((item.target || {}).id) }

function toCandidates(items) {
  return (items || []).filter(isTitle).map(item => ({
    kind: item.target_type,
    providerId: text(item.target.id),
    title: text(item.target.title),
    year: yearOf(item.target.year),
    posterUrl: text(item.target.cover_url),
    // 评价人数折算成热度，量级与 TMDB 的热度相同（0 到 50）。
    popularity: Math.min((Number((item.target.rating || {}).count) || 0) / 200, 50),
  }))
}

function toDetails(body) {
  const released = text((body.pubdate || [])[0])
  const poster = text((body.pic || {}).large) || text(body.cover_url)
  return {
    title: text(body.title),
    originalTitle: text(body.original_title),
    aliases: texts(body.aka).map(withoutRegion).filter(name => name),
    overview: text(body.intro),
    year: yearOf(body.year),
    premiered: (/^\d{4}-\d{2}-\d{2}/.exec(released) || [])[0], // 有的只写「2024(中国大陆)」，没有日期
    rating: positive((body.rating || {}).value),
    genres: texts(body.genres),
    countries: texts(body.countries),
    posterUrls: poster ? [poster] : [],
    directors: names(body.directors),
    actors: toActors(body.actors),
  }
}

// withoutRegion 去掉别名后面的地区，如「月黑高飞(港)」。
function withoutRegion(name) {
  const at = name.lastIndexOf('(')
  return at > 0 && name.endsWith(')') ? name.slice(0, at).trim() : name
}

// ---- 网页的接口 ----

function webFetch(path, round) {
  return round.fetch(WEB + path, withCookie({
    'User-Agent': text(config.user_agent), Referer: WEB + '/', 'Accept-Language': 'zh-CN,zh;q=0.9',
  }))
}

function withCookie(headers) {
  const cookie = text(config.cookie)
  return cookie ? { ...headers, Cookie: cookie } : headers
}

function suggestSearch(keyword, round) {
  const found = suggest(keyword, round)
  watchEmpties(found.length === 0, round)
  return found
}

// watchEmpties 认出「被限流时返回空列表」。真的没有的片也返回空，分不清时把它当成没找到，这部片就漏了。
// 只有确认被限流才算被拒绝：停掉搜索建议，这部片稍后再试。
function watchEmpties(empty, round) {
  const empties = empty ? remember('empties', 0) + 1 : 0
  if (empties < SUSPICIOUS_EMPTIES) {
    if (empties || remember('empties', 0)) save('empties', empties)
    return
  }
  const limited = suggest(KNOWN_TITLE, round).length === 0
  // 确认被限流时只退一步：恢复以后第一次为空就再确认，不用重新数起。
  save('empties', limited ? SUSPICIOUS_EMPTIES - 1 : 0)
  if (!limited) return
  count('suggest', true)
  throw refusal(t('suggest_limited', '豆瓣的搜索建议一直返回空，被限流了'))
}

function remember(key, fallback) {
  try { return store.get(key) || fallback } catch (e) { return fallback }
}

function suggest(keyword, round) {
  const body = parse(webFetch('/j/subject_suggest?q=' + url.queryEscape(keyword), round))
  if (!Array.isArray(body)) throw unreadable()
  keepFound(body.map(item => ({ id: text(item.id), title: text(item.title), poster: largePoster(item.img), countries: [] })))
  return body.filter(item => text(item.id)).map(item => ({
    kind: text(item.episode) ? 'tv' : item.type === 'movie' ? 'movie' : '',
    providerId: text(item.id),
    title: text(item.title),
    originalTitle: text(item.sub_title),
    year: yearOf(String(item.year || '').slice(0, 4)),
    posterUrl: text(item.img),
  }))
}

// keepFound 记住搜到的片名、海报和地区。只能用搜索建议取详情时，它不给海报，合拍片也只给第一个地区，从这里补，
// 不用多发请求。两种搜索给的不一样，后搜到的没有时留着先前的。
function keepFound(items) {
  for (const item of items.filter(one => one.id).slice(0, FOUND_PER_SEARCH)) {
    const slot = foundSlot(item.id)
    const kept = remember(slot, [])
    const known = kept.find(one => one.id === item.id) || {}
    const next = { ...item, poster: item.poster || known.poster || '', countries: item.countries.length ? item.countries : known.countries || [] }
    save(slot, [next, ...kept.filter(one => one.id !== item.id)].slice(0, FOUND_PER_SLOT))
  }
}

function foundSlot(id) { return 'found:' + (Number(id) % FOUND_SLOTS || 0) }

// largePoster 把搜索结果里的小图换成和详情一样大的那张，不认识的地址不要。
function largePoster(address) {
  const [, server, name] = /^https:\/\/[a-z]+(\d)[\w-]*\.doubanio\.com\/.*\/public\/(p\d+\.\w+)/.exec(text(address)) || []
  return name ? 'https://img' + server + '.doubanio.com/view/photo/m_ratio_poster/public/' + name : ''
}

function abstractDetails(id, round) {
  const subject = parse(webFetch('/j/subject_abstract?subject_id=' + url.queryEscape(id), round)).subject || {}
  const known = remember(foundSlot(id), []).find(item => item.id === id) || {}
  // 标题形如「肖申克的救赎 The Shawshank Redemption (1994)」，年份前面常有看不见的方向符号。
  const full = text(subject.title)
  const whole = full.replace(/[\u200e\s]*\(\d{4}\)\s*$/, '').trim() || full
  // 原名是繁体时看不出从哪里拆，如「海角七号 海角七號」，用搜到的片名认。
  const [title, originalTitle] = known.title && whole.startsWith(known.title + ' ') ? [known.title, whole.slice(known.title.length + 1).trim()] : splitTitle(whole)
  const poster = text((subject.pic || {}).large) || known.poster
  const countries = known.countries || []
  return {
    title,
    originalTitle,
    overview: text(subject.short_description), // 现在都不给了
    year: yearOf(subject.release_year),
    rating: positive(subject.rate),
    genres: texts(subject.types),
    countries: countries.length ? countries : texts([subject.region]),
    posterUrls: poster ? [poster] : [],
    directors: texts(subject.directors),
    actors: toActors(texts(subject.actors).map(name => ({ name }))),
  }
}

// splitTitle 在第一个「空格加拉丁字母」处拆开中文名和原名。前半段没有汉字就不拆。
function splitTitle(whole) {
  const clean = whole.replace(/\u200e/g, '')
  const at = clean.search(/ [A-Za-z]/)
  const chinese = at > 0 ? clean.slice(0, at).trim() : ''
  return /[\u3400-\u9fff\uf900-\ufaff]/.test(chinese) ? [chinese, clean.slice(at + 1).trim()] : [whole, '']
}

// pageDetails 读网页，是最后的办法。资料在页面里的一段 JSON 里，编号和又名只有正文里有。
function pageDetails(id, round) {
  const page = webFetch('/subject/' + pathEscape(id) + '/', round)
  const script = html.parse(page).first('script[type="application/ld+json"]')
  let body = {}
  try { body = script ? JSON.parse(script.text().replace(/\n/g, ' ')) : {} } catch (e) { /* 只用正文里的 */ }
  const inPage = pattern => (pattern.exec(page) || ['', ''])[1].trim()
  const imdb = inPage(/IMDb:\s*(tt\d{5,10})/)
  const released = text(body.datePublished)
  return {
    title: text(body.name) || inPage(/<span property="v:itemreviewed">([^<]+)<\/span>/),
    originalTitle: inPage(/又名:<\/span>\s*([^<\n]+)/).split(' / ')[0].trim(),
    overview: text(body.description).replace(/\u00a0/g, ' '),
    year: /^\d{4}/.test(released) ? Number(released.slice(0, 4)) : undefined,
    premiered: released,
    rating: positive((body.aggregateRating || {}).ratingValue),
    genres: texts(body.genre),
    countries: texts(inPage(/制片国家\/地区:<\/span>\s*([^<\n]+)/).split('/')),
    posterUrls: texts([].concat(body.image || [])),
    directors: names(body.director),
    actors: toActors(body.actor),
    externalIds: imdb ? { imdb } : {},
  }
}

// ---- 小工具 ----

function parse(content) {
  let body = null
  try { body = JSON.parse(content) } catch (e) { /* 下面统一说明 */ }
  if (!body || typeof body !== 'object') throw unreadable()
  return body
}

function unreadable() { return fail('unavailable', t('unreadable', '豆瓣返回的内容看不懂')) }

// refusal 是豆瓣拒绝了这种请求方式，要让它停一会儿。
function refusal(message) {
  const error = fail('rate_limited', message)
  error.refused = true
  return error
}

function fail(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

function text(value) { return typeof value === 'string' ? value.trim() : '' }
function texts(values) { return (values || []).map(text).filter(value => value) }
function names(people) { return texts((people || []).map(person => person.name)) }

// 序号按原来的位置算，名字为空的跳过。
function toActors(people) {
  return (people || []).map((person, order) => ({ name: text(person.name), order })).filter(person => person.name)
}

function positive(value) { return Number(value) > 0 ? Number(value) : undefined }

function yearOf(value) {
  const year = /^\d+$/.test(text(value)) ? Number(text(value)) : 0
  return year > 1800 ? year : undefined
}

// pathEscape 转义路径里的一段。encodeURIComponent 不处理这几个符号。
function pathEscape(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
}
