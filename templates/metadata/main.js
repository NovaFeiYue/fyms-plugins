/// <reference path="../../sdk/index.d.ts" />
// 刮削源模板：从一份片单文件里找影片。换成网站接口时，主要改 loadCatalog。

// 旧版 FYMS 没有 fyms，只显示原文。
/** @type {Fyms.Texts['t']} */
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => String(values[name])) : fyms.t

definePlugin({
  metadata: {
    // 返回可能的几部，由 FYMS 按片名和年份判断是哪一部。没有找到返回空列表，出错要抛错，两者不能混。
    search(q) {
      const wanted = [plain(q.title), plain(q.originalTitle)].filter(Boolean)
      const items = loadCatalog()
        .filter(film => film.media === q.media)
        .filter(film => [film.title, film.originalTitle, ...(film.aliases || [])].map(plain).some(name => name && wanted.some(title => name.includes(title))))
        .slice(0, 10)
        .map(film => ({
          providerId: film.id, title: film.title, originalTitle: film.originalTitle, aliases: film.aliases, year: film.year,
          posterUrl: absolute(film.poster), externalIds: film.externalIds,
        }))
      return { ok: true, data: { items } }
    },

    get(q) {
      const film = loadCatalog().find(item => item.id === q.id && item.media === q.media)
      if (!film) throw failure('not_found', t('no_title', '片单里没有这部'))
      return {
        ok: true,
        data: {
          title: film.title, originalTitle: film.originalTitle, aliases: film.aliases, year: film.year,
          overview: film.overview, premiered: film.premiered, rating: film.rating, genres: film.genres,
          directors: film.directors, actors: (film.actors || []).map((name, order) => ({ name, order })),
          posterUrls: film.poster ? [absolute(film.poster)] : [], externalIds: film.externalIds,
        },
      }
    },

    probe() { return { ok: true, data: { hit: loadCatalog(true).length > 0 } } },
  },

  test() {
    return { ok: true, data: { message: t('connected', '连接正常，片单里有 {count} 部', { count: loadCatalog(true).length }) } }
  },
})

/**
 * @typedef {{
 *   id: string, media: 'movie' | 'series', title: string, originalTitle?: string, aliases?: string[], year?: number,
 *   overview?: string, premiered?: string, rating?: number, genres?: string[], directors?: string[], actors?: string[],
 *   poster?: string, externalIds?: Record<string, string>
 * }} Film
 * @param {boolean} [refresh]
 * @returns {Film[]}
 */
function loadCatalog(refresh) {
  // 刮削一部片会先搜索再取资料，存一会儿就不用每次都下载。地址放进键里，换了地址不会再用旧的。
  const key = 'catalog:' + crypto.md5(config.catalog)
  const saved = refresh ? null : store.get(key)
  if (saved) return saved
  const response = http.fetch(config.catalog)
  if (response.status !== 200) throw failure('unavailable', t('bad_status', '服务器返回 {status}', { status: response.status }))
  let films
  try { films = JSON.parse(response.body).films } catch (e) { /* 下面统一说明 */ }
  if (!Array.isArray(films)) throw failure('invalid_config', t('not_catalog', '这个地址返回的不是片单文件，请检查地址'))
  store.set(key, films, 600)
  return films
}

/** @param {string} [address] */
function absolute(address) { return address ? url.resolve(config.catalog, address) : '' }

/** @param {Fyms.ErrorCode} code @param {string} message */
function failure(code, message) { return Object.assign(new Error(message), { code }) }

/** @param {string} [text] */
function plain(text) { return String(text || '').toLowerCase().replace(/[\s:：·,，.。!！?？-]/g, '') }
