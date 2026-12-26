/// <reference path="../../sdk/index.d.ts" />
// 弹幕模板：从一份目录文件里找作品，弹幕是 B 站的 XML 格式。换成你自己的来源时，主要改 loadCatalog 和 fetch。

// 旧版 FYMS 没有 fyms，只显示原文。
/** @type {Fyms.Texts['t']} */
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => String(values[name])) : fyms.t

definePlugin({
  danmaku: {
    // 自动匹配：片名、季号、集号都对上才返回，拿不准就返回空列表。
    match(q) {
      const works = loadCatalog().filter(work => same(work.title, q.title) || same(work.title, q.originalTitle))
      const dated = works.filter(work => !q.year || !work.year || Math.abs(work.year - q.year) <= 1)
      if (dated.length !== 1) return { ok: true, data: { items: [] } }
      const episodes = toEpisodes(dated[0])
      const found = q.episode === undefined
        ? (episodes.length === 1 ? episodes : [])
        : episodes.filter(episode => episode.number === q.episode && (episode.season || 1) === (q.season === undefined ? 1 : q.season))
      return { ok: true, data: { items: found.length === 1 ? found : [] } }
    },

    search(q) {
      const keyword = plain(q.keyword)
      const works = keyword ? loadCatalog().filter(work => plain(work.title).includes(keyword)) : []
      return { ok: true, data: { items: works.map(work => ({ id: work.id, title: work.title, year: work.year, episodeCount: work.episodes.length })) } }
    },

    episodes(q) {
      const work = loadCatalog().find(item => item.id === q.workId)
      if (!work) throw failure('not_found', t('no_work', '目录里没有这部作品'))
      return { ok: true, data: { items: toEpisodes(work) } }
    },

    fetch(q) {
      const page = html.parse(download(url.resolve(config.catalog, q.episodeId)))
      const comments = page.find('d').map(node => {
        const [seconds, mode, , color] = String(node.attr('p')).split(',')
        return { timeMs: Number(seconds) * 1000, mode: MODES[mode] || MODES[1], color: Number(color), text: node.text() }
      }).filter(comment => comment.timeMs >= 0 && comment.text)
      return { ok: true, data: { comments }, cache: { store: 'disk', maxAgeSec: 86400 } }
    },
  },

  test() {
    return { ok: true, data: { message: t('connected', '连接正常，目录里有 {count} 部作品', { count: loadCatalog(true).length }) } }
  },
})

/** @type {Record<string, Fyms.DanmakuComment['mode']>} */
const MODES = { 1: 'scroll', 4: 'bottom', 5: 'top' }

/**
 * @typedef {{ id: string, title: string, year?: number, episodes: { file: string, title: string, season?: number, number?: number }[] }} Work
 * @param {boolean} [refresh]
 * @returns {Work[]}
 */
function loadCatalog(refresh) {
  // 地址也放进键里：用户换了地址，就不会再用旧目录。
  const key = 'catalog:' + crypto.md5(config.catalog)
  const saved = refresh ? null : store.get(key)
  if (saved) return saved
  let works
  try { works = JSON.parse(download(config.catalog)).works } catch (e) {
    if (e.code) throw e
  }
  if (!Array.isArray(works)) throw failure('invalid_config', t('not_catalog', '这个地址返回的不是目录文件，请检查地址'))
  store.set(key, works, 600)
  return works
}

/** @param {Work} work */
function toEpisodes(work) {
  return work.episodes.map(episode => ({
    id: episode.file, workId: work.id, workTitle: work.title, title: episode.title, season: episode.season, number: episode.number,
  }))
}

/** @param {string} address */
function download(address) {
  const response = http.fetch(address)
  if (response.status === 200) return response.body
  if (response.status === 404) throw failure('not_found', t('no_file', '服务器上没有这个文件'))
  if (response.status === 401 || response.status === 403) throw failure('forbidden', t('refused', '服务器拒绝访问'))
  throw failure('unavailable', t('bad_status', '服务器返回 {status}', { status: response.status }))
}

/** @param {Fyms.ErrorCode} code @param {string} message */
function failure(code, message) { return Object.assign(new Error(message), { code }) }

/** @param {string} [text] */
function plain(text) { return String(text || '').toLowerCase().replace(/[\s:：·,，.。!！?？-]/g, '') }

/** @param {string} left @param {string} [right] */
function same(left, right) { return plain(left) !== '' && plain(left) === plain(right) }
