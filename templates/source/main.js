/// <reference path="../../sdk/index.d.ts" />
// 在线源模板：站点是一份片单文件。换成网站接口时，主要改 load 和 toTitle。
//
// 每次调用只管 q.site.endpoint 这一个地址，换镜像由 FYMS 做。站点出的问题都抛 unavailable，
// 只有站点明确说没有这部片时才返回 missing，否则片目会被标成已下架。

// 旧版 FYMS 没有 fyms，只显示原文。
/** @type {Fyms.Texts['t']} */
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => String(values[name])) : fyms.t

const PAGE_SIZE = 20

definePlugin({
  source: {
    check(q) {
      return { ok: true, data: { ok: load(q.site).length > 0 } }
    },

    // 站点配置里写了分类就不会问这个方法。
    categories(q) {
      const names = [...new Set(load(q.site).map(film => film.category).filter(Boolean))]
      return { ok: true, data: { items: names.map(name => ({ id: name, name })) } }
    },

    list(q) {
      const films = load(q.site)
        .filter(film => !q.category || film.category === q.category)
        .filter(film => !q.keyword || film.title.toLowerCase().includes(q.keyword.toLowerCase()))
      const items = films.slice((q.page - 1) * PAGE_SIZE, q.page * PAGE_SIZE).map(toTitle)
      return { ok: true, data: { items, page: q.page, pageCount: Math.ceil(films.length / PAGE_SIZE), total: films.length } }
    },

    detail(q) {
      const film = load(q.site).find(item => item.id === q.id)
      if (!film) return { ok: true, data: { state: 'missing' } }
      const single = film.files.length === 1
      const playables = film.files.map((file, index) => ({
        key: single ? 'movie' : 'e' + (index + 1),
        name: single ? '播放' : '第 ' + (index + 1) + ' 集',
        // ref 是给自己留的内容，取播放地址时会原样交回来。
        lines: [{ key: 'main', name: '默认线路', ref: file }],
      }))
      return { ok: true, data: { state: playables.length ? 'ok' : 'empty', item: toTitle(film), playables } }
    },

    // 播放时才调用，适合地址有时效的站点。这里只是把相对地址补全。
    resolve(q) {
      const variants = q.lines.filter(line => line.ref).map(line => ({ key: line.key, name: line.name, url: url.resolve(q.site.endpoint + '/', line.ref) }))
      return { ok: true, data: { variants } }
    },
  },

  // 插件自己没有设置，也不知道有哪些站点，这里没有东西可以请求。
  test() {
    return { ok: true, data: { message: t('ready', '插件正常。站点能不能用，到「在线媒体」里逐个检测') } }
  },
})

/**
 * @typedef {{ id: string, title: string, year?: number, category?: string, summary?: string, poster?: string, updated?: string, files: string[] }} Film
 * @param {Fyms.SourceSite} site
 * @returns {Film[]}
 */
function load(site) {
  const response = http.fetch(site.endpoint + '/' + (site.config.catalog || 'titles.json'), { headers: { 'User-Agent': site.userAgent, Referer: site.referer } })
  if (response.status !== 200) throw failure('unavailable', t('bad_status', '站点返回 {status}', { status: response.status }))
  let films
  try { films = JSON.parse(response.body).films } catch (e) { /* 下面统一说明 */ }
  if (!Array.isArray(films)) throw failure('unavailable', t('not_list', '站点返回的不是片单'))
  // 海报地址相对片单文件，先补全，后面就不用再带着站点。
  return films.map(film => ({ ...film, files: film.files || [], poster: film.poster && url.resolve(site.endpoint + '/', film.poster) }))
}

/** @param {Film} film @returns {Fyms.SourceTitle} */
function toTitle(film) {
  return {
    externalId: film.id, name: film.title, kind: film.files.length > 1 ? 'series' : 'movie', year: film.year, summary: film.summary,
    categoryId: film.category, categoryName: film.category, upstreamUpdatedAt: film.updated,
    poster: film.poster ? { url: film.poster } : undefined, episodeCount: film.files.length > 1 ? film.files.length : undefined,
  }
}

/** @param {Fyms.ErrorCode} code @param {string} message */
function failure(code, message) { return Object.assign(new Error(message), { code }) }
