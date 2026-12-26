// Subsonic / OpenSubsonic 服务器（Navidrome、Gonic、Airsonic 等）当音乐源。
// 接口说明：https://opensubsonic.netlify.app 。老服务器没有的新接口都有后备办法。

// 给人看的话用 t(代码, 原文, 参数) 写，译文在 plugin.json 的 i18n 里。旧版 FYMS 没有 fyms，只显示原文。
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => [].concat(values[name]).join('、')) : fyms.t

const MINUTE = 60, HOUR = 60 * MINUTE, DAY = 24 * HOUR // 秒
const API_VERSION = '1.13.0' // 支持令牌登录的最低版本。写高了，老服务器会拒绝

function fail(code, message) { return Object.assign(new Error(message), { code }) }
function list(value) { return Array.isArray(value) ? value : value ? [value] : [] } // 有的服务器只有一项时不给数组
function text(value) { return value === undefined || value === null ? '' : String(value).trim() }

// compact 去掉没有值的字段。
function compact(object) {
  for (const key of Object.keys(object)) {
    const value = object[key]
    if (value === undefined || value === null || value === '' || Array.isArray(value) && !value.length) delete object[key]
  }
  return object
}

function done(data, maxAgeSec) { return { ok: true, data, cache: maxAgeSec ? { store: 'memory', maxAgeSec } : { store: 'none', maxAgeSec: 0 } } }

// ---- 登录和请求 ----

// 用户常把网页的地址整个贴过来，去掉 /app/ 之后的、/rest 和参数。
const base = text(config.url).replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/\/(app(\/.*)?|rest(\/.*)?)$/, '')

// signature 是网址里的登录信息。盐固定，同样的内容每次地址都一样。
function signature() {
  if (config.auth === 'apikey') {
    if (!config.api_key) throw fail('invalid_config', t('no_key', '还没有填 API 密钥'))
    return { apiKey: config.api_key }
  }
  if (!config.username || !config.password) throw fail('invalid_config', t('no_login', '还没有填用户名或密码'))
  if (store.get(plainKey())) return { u: config.username, p: 'enc:' + bytes.toHex(bytes.fromText(config.password)) }
  const salt = crypto.sha256('fyms.subsonic ' + config.username + ' ' + base).slice(0, 16)
  return { u: config.username, t: crypto.md5(config.password + salt), s: salt }
}

// plainKey 记着「这台服务器不认令牌」。换了地址或用户名就重新试。
function plainKey() { return 'plain:' + crypto.sha256(base + '\n' + config.username).slice(0, 16) }

function query(values) {
  return Object.keys(values).filter(key => values[key] !== undefined && values[key] !== '')
    .map(key => encodeURIComponent(key) + '=' + encodeURIComponent(values[key])).join('&')
}

// address 是带登录信息的地址，只能马上用掉，不能放进返回的资料里。
function address(method, params) {
  return base + '/rest/' + method + '?' + query({ ...params, ...signature(), v: API_VERSION, c: 'FYMS', f: 'json' })
}

let server = {} // 服务器在每次回答里都带着的名字和版本

// ask 问一个接口，返回 subsonic-response 里的内容。
function ask(method, params, options) {
  const response = http.fetch(address(method, params), { timeoutMs: 8000, ...options })
  let answer
  try { answer = JSON.parse(response.body)['subsonic-response'] } catch (e) { /* 不是 JSON，下面说明 */ }
  if (!answer) throw refused(response.status)
  server = { type: text(answer.type), version: text(answer.serverVersion), open: !!answer.openSubsonic }
  if (answer.status === 'ok') return answer
  const code = answer.error ? Number(answer.error.code) : 0
  if (code === 41 && config.auth !== 'apikey' && !store.get(plainKey())) {
    store.set(plainKey(), true)
    return ask(method, params, options)
  }
  throw explain(code, text(answer.error && answer.error.message))
}

// refused 和 explain 的说明会接在源的名字后面显示，所以开头不写「服务器」。
function refused(status) {
  switch (status) {
    case 401: case 403: return fail('invalid_config', t('gate', '前面还有一道登录（返回 {status}）。请填能直接打开音乐服务器的地址', { status }))
    case 404: return Object.assign(fail('invalid_config', t('not_subsonic', '这个地址不是 Subsonic 服务器，请检查服务器地址')), { missing: true })
    case 410: case 501: return Object.assign(fail('unsupported', t('server_lacks', '服务器不支持')), { missing: true })
    case 429: return fail('rate_limited', t('too_often', '请求太频繁，请稍后再试'))
  }
  if (status >= 500) return fail('unavailable', t('bad_status', '出错了，返回 {status}', { status }))
  return fail('invalid_config', t('not_answer', '返回的不是 Subsonic 的内容，请检查服务器地址'))
}

function explain(code, message) {
  switch (code) {
    case 40: return fail('invalid_config', t('bad_login', '用户名或密码不对，请在插件设置里改'))
    case 41: return fail('invalid_config', t('need_key', '这台服务器不能用密码登录，请换成 API 密钥'))
    case 42: return fail('invalid_config', config.auth === 'apikey' ? t('need_password', '这台服务器不支持 API 密钥，请换成用户名和密码') : t('need_key', '这台服务器不能用密码登录，请换成 API 密钥'))
    case 43: case 44: return fail('invalid_config', t('bad_key', 'API 密钥不对，或者已经作废，请在插件设置里改'))
    case 50: return fail('forbidden', t('no_permission', '这个用户没有权限'))
    case 60: return fail('forbidden', t('trial_over', '试用期过了'))
    case 70: return fail('not_found', t('gone', '服务器上没有这项内容'))
    case 10: if (config.auth === 'apikey') return fail('invalid_config', t('need_password', '这台服务器不支持 API 密钥，请换成用户名和密码')); break
    case 20: case 30: return fail('unsupported', t('versions', '版本太旧或太新，对不上'))
  }
  // 没有这个接口时，有的服务器也用通用的错误代码，只能看说明。别的都是出错，不能当成没有。
  return Object.assign(fail('unavailable', t('api_error', '返回错误：{reason}', { reason: message.slice(0, 100) || t('unknown', '出错了') })), { missing: /not (implemented|supported|found)|unknown|unsupported/i.test(message) })
}

// attempt 问一个可能没有的接口。服务器没有它、或者说没有内容时得到 undefined；连不上、登录不对照样抛出去。
function attempt(method, params, options) {
  try { return ask(method, params, options) } catch (e) {
    if (e.missing || e.code === 'not_found' || e.code === 'unsupported' || e.code === 'forbidden') return undefined
    throw e
  }
}

// ---- 换成 FYMS 的实体 ----

const LOSSLESS = ['flac', 'alac', 'wav', 'aif', 'aiff', 'ape', 'wv', 'tta', 'tak', 'dsf', 'dff', 'shn']
const CODECS = { m4a: 'aac', mp4: 'aac', m4b: 'aac', ogg: 'vorbis', oga: 'vorbis', wav: 'pcm', aif: 'pcm', aiff: 'pcm', dsf: 'dsd', dff: 'dsd', wma: 'wmav2' }
const CONTAINERS = { m4b: 'm4a', oga: 'ogg', opus: 'ogg', aif: 'aiff', alac: 'm4a' }
const RANK = ['low', 'standard', 'high', 'lossless', 'hires']

// cover 不带登录信息，这样才能存。真正下载时 FYMS 用 image 方法换。
function cover(id) { return text(id) ? { url: base + '/rest/getCoverArt?' + query({ id: text(id), size: 800 }) } : undefined }

function credits(entries, id, name) {
  const named = list(entries).filter(one => text(one.name)).map(one => compact({ id: text(one.id), name: text(one.name) }))
  return named.length ? named : text(name) ? [compact({ id: text(id), name: text(name) })] : []
}

function date(value, year) {
  if (value && value.year) return [value.year, value.month, value.day].filter(Boolean).map(n => String(n).padStart(2, '0')).join('-')
  return year > 0 ? String(year) : undefined
}

function genres(item) {
  const named = list(item.genres).map(one => text(one.name || one)).filter(Boolean)
  return named.length ? named : [text(item.genre)].filter(Boolean)
}

// file 从歌曲资料里取出文件的规格，也放进 hint，放歌时就不用再问一次。
function file(item) {
  const suffix = text(item.suffix).toLowerCase()
  const spec = { s: suffix, z: Number(item.size) || 0, b: Number(item.bitRate) || 0, r: Number(item.samplingRate) || 0, d: Number(item.bitDepth) || 0,
    c: Number(item.channelCount) || 0, t: Number(item.duration) || 0 }
  const gain = item.replayGain || {}
  if (gain.trackGain) Object.assign(spec, { g: gain.trackGain, k: gain.trackPeak })
  // m4a 里可能是 AAC，也可能是 ALAC，只能靠码率和位深分。
  if (suffix === 'm4a' && (spec.d > 0 && spec.b > 400 || spec.b > 600)) spec.s = 'alac'
  return spec
}

function tierOf(spec) {
  if (LOSSLESS.includes(spec.s)) return spec.d > 16 || spec.r > 48000 ? 'hires' : 'lossless'
  if (!spec.b) return 'standard'
  const [high, standard] = spec.s === 'opus' ? [160, 80] : [224, 112] // 同样的码率，Opus 好听得多
  return spec.b >= high ? 'high' : spec.b >= standard ? 'standard' : 'low'
}

function track(item) {
  const spec = file(item)
  const more = list(item.contributors).filter(one => ['composer', 'lyricist', 'arranger', 'producer'].includes(one.role) && one.artist && text(one.artist.name))
    .map(one => compact({ id: text(one.artist.id), name: text(one.artist.name), role: one.role }))
  return compact({
    ref: { type: 'track', id: text(item.id) }, title: text(item.title),
    artists: [...credits(item.artists, item.artistId, item.artist || item.displayArtist), ...more],
    album: text(item.album) ? compact({ id: text(item.albumId), title: text(item.album), cover: cover(item.coverArt) }) : undefined,
    cover: cover(item.coverArt), durationMs: spec.t * 1000 || undefined, trackNo: item.track || undefined, discNo: item.discNumber || undefined,
    releaseDate: date(null, item.year), genres: genres(item), isrc: text(list(item.isrc)[0]), explicit: item.explicitStatus === 'explicit' || undefined,
    tiers: tiersOf(spec), access: 'free', hint: JSON.stringify(spec),
  })
}

function tracks(items) { return list(items).filter(item => !item.isDir && !item.isVideo && text(item.id) && text(item.title)).map(track) }

const KINDS = { album: 'album', ep: 'ep', single: 'single', live: 'live', compilation: 'compilation', soundtrack: 'soundtrack' }

function album(item) {
  const types = list(item.releaseTypes).map(type => text(type).toLowerCase())
  const kind = ['live', 'compilation', 'soundtrack', 'ep', 'single', 'album'].find(type => types.includes(type))
  return compact({
    ref: { type: 'album', id: text(item.id) }, title: text(item.name || item.title || item.album), subtitle: text(item.version),
    artists: credits(item.artists, item.artistId, item.artist || item.displayArtist), cover: cover(item.coverArt),
    releaseDate: date(item.originalReleaseDate, 0) || date(item.releaseDate, item.year), genres: genres(item),
    kind: item.isCompilation ? 'compilation' : KINDS[kind], label: text((list(item.recordLabels)[0] || {}).name),
    trackCount: Number(item.songCount) || undefined, discCount: list(item.discTitles).length || undefined,
  })
}

function artist(item) {
  return compact({ ref: { type: 'artist', id: text(item.id) }, title: text(item.name), cover: cover(item.coverArt), albumCount: Number(item.albumCount) || undefined })
}

function playlist(item) {
  return compact({
    ref: { type: 'playlist', id: text(item.id) }, title: text(item.name), description: text(item.comment), owner: text(item.owner), cover: cover(item.coverArt),
    trackCount: Number(item.songCount) || undefined, updatedAt: Date.parse(item.changed || item.created) || undefined,
  })
}

const some = make => items => list(items).filter(item => text(item.id)).map(make).filter(one => one.title)
const albums = some(album), artists = some(artist), playlists = some(playlist)

// ---- 分页 ----

function offsetOf(cursor) { return Math.max(0, parseInt(cursor, 10) || 0) }

// slice 给一次就全部返回的接口用。
function slice(items, q) {
  const from = offsetOf(q.cursor), next = from + q.limit
  return compact({ items: items.slice(from, next), total: items.length, next: next < items.length ? String(next) : undefined })
}

// paged 给按位置翻页的接口用。got 是服务器这一页给了几项，不够一页就是到底了。
function paged(items, got, q) { return compact({ items, next: got >= q.limit ? String(offsetOf(q.cursor) + got) : undefined }) }

// page 补上空的 items：没有内容不是错误。
function page(data, maxAgeSec) { return done({ ...data, items: data.items || [] }, maxAgeSec) }

// ---- 搜索 ----

const FOUND = { track: ['song', tracks], album: ['album', albums], artist: ['artist', artists] }

function searchThree(words, counts) {
  const all = { songCount: 0, albumCount: 0, artistCount: 0, ...counts }
  return ask('search3', { query: words, ...all }).searchResult3 || {}
}

function playlistsNamed(words) {
  const wanted = words.toLowerCase().split(/\s+/)
  return playlists((ask('getPlaylists').playlists || {}).playlist).filter(one => wanted.every(word => one.title.toLowerCase().includes(word)))
}

function search(q) {
  if (q.type === 'playlist') return page(slice(playlistsNamed(q.query), q), 5 * MINUTE)
  if (!FOUND[q.type]) throw fail('unsupported', t('no_search', '不支持这种搜索'))
  const [name, make] = FOUND[q.type]
  const found = list(searchThree(q.query, { [name + 'Count']: q.limit, [name + 'Offset']: offsetOf(q.cursor) })[name])
  return page(paged(make(found), found.length, q), 5 * MINUTE)
}

function searchAll(q) {
  const found = searchThree(q.query, { songCount: q.limit, albumCount: q.limit, artistCount: q.limit })
  return done({ tracks: tracks(found.song), albums: albums(found.album), artists: artists(found.artist), playlists: playlistsNamed(q.query).slice(0, q.limit) }, 5 * MINUTE)
}

// match 给导入歌单、本地歌曲找对应用。先连歌手一起搜，搜不到再只搜歌名：歌手的写法常常不一样。
function match(q) {
  const find = words => tracks(searchThree(words, { songCount: 10 }).song)
  const results = q.items.map(wanted => {
    const title = text(wanted.title).replace(/[（(\[【].*?[)）\]】]/g, ' ').trim() || text(wanted.title)
    let items = wanted.artists && wanted.artists.length ? find(title + ' ' + wanted.artists[0]) : []
    if (!items.length) items = find(title)
    return { items }
  })
  return done({ results }, HOUR)
}

// ---- 详情和子项 ----

function songOf(id) { return whole(ask('getSong', { id }).song) }
function albumOf(id) { return whole(ask('getAlbum', { id }).album, 'song') }
function artistOf(id) { return whole(ask('getArtist', { id }).artist) }
function playlistOf(id) { return whole(ask('getPlaylist', { id }).playlist, 'entry') }

// whole 核对给全了没有。空的歌单可以不写 entry，但写着有歌却没有给的是回答残缺，不能当成空的。
function whole(item, songs) {
  if (!item || typeof item !== 'object' || songs && Number(item.songCount) > 0 && !list(item[songs]).length) throw fail('unavailable', t('incomplete', '回答缺了一部分，稍后再试'))
  return item
}

// notes 去掉简介里的标签和「在 Last.fm 上查看更多」。
function notes(value) {
  return text(value).replace(/<a\s[\s\S]*?<\/a>\.?/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()
}

// extra 问要由服务器去别的网站取的内容：简介、热门歌曲、相似歌曲。第一次可能要好几秒，等不到就不要了，都有后备办法。
function extra(method, params) {
  try { return ask(method, params, { timeoutMs: 2000 }) } catch (e) { return undefined }
}

function get(q) {
  const id = q.ref.id
  switch (q.ref.type) {
    case 'track': return done(found(track(songOf(id))), HOUR)
    case 'album': {
      const info = extra('getAlbumInfo2', { id })
      return done(compact({ ...found(album(albumOf(id))), description: notes(info && info.albumInfo && info.albumInfo.notes) }), HOUR)
    }
    case 'artist': {
      const info = extra('getArtistInfo2', { id, count: 0 })
      return done(compact({ ...found(artist(artistOf(id))), description: notes(info && info.artistInfo2 && info.artistInfo2.biography) }), HOUR)
    }
    case 'playlist': return done(found(playlist(playlistOf(id))), 5 * MINUTE)
  }
  throw fail('unsupported', t('no_type', '不支持这种内容'))
}

// 回答里没有内容是服务器的问题，不能当成「没有这一项」。
function found(entity) {
  if (!entity.ref.id || !entity.title) throw fail('unavailable', t('nothing', '没有给出内容'))
  return entity
}

function children(q) {
  const id = q.ref.id
  switch (q.ref.type + ' ' + q.relation) {
    case 'album tracks': return page(slice(tracks(albumOf(id).song), q), 10 * MINUTE)
    case 'playlist tracks': return page(slice(tracks(playlistOf(id).entry), q), 5 * MINUTE)
    case 'artist albums': return page(slice(newestFirst(albums(artistOf(id).album)), q), 10 * MINUTE)
    case 'artist tracks': return page(artistTracks(id, q), 10 * MINUTE)
    case 'artist similar': {
      const info = extra('getArtistInfo2', { id, count: q.limit })
      return page({ items: artists(info && info.artistInfo2 && info.artistInfo2.similarArtist).slice(0, q.limit) }, HOUR)
    }
    case 'track similar': return page({ items: similar(id, q.limit) })
  }
  throw fail('unsupported', t('unsupported', '不支持'))
}

function newestFirst(items) { return items.sort((a, b) => text(b.releaseDate).localeCompare(text(a.releaseDate))) }

// artistTracks 先给服务器说的热门歌曲。多数服务器没有接 Last.fm，得到空的，就按专辑一张张列。
function artistTracks(id, q) {
  const whole = artistOf(id)
  if (!q.cursor) {
    const top = extra('getTopSongs', { artist: text(whole.name), count: q.limit })
    const items = tracks(top && top.topSongs && top.topSongs.song)
    if (items.length) return { items }
  }
  const order = newestFirst(albums(whole.album)), items = []
  let at = offsetOf(q.cursor)
  // 一页最多看 10 张专辑：合辑里可能只有一首是他的。
  for (const last = at + 10; at < order.length && at < last && items.length < q.limit; at++) {
    const one = albumOf(order[at].ref.id), own = text(one.artistId) === id
    items.push(...tracks(one.song).filter(song => own || song.artists.some(who => who.id === id)))
  }
  return compact({ items, next: at < order.length ? String(at) : undefined })
}

// similar 找听感相近的。服务器没有推荐能力时，用同风格、同歌手的随机歌曲凑，免得「相似歌曲电台」是空的。
function similar(id, limit) {
  const others = items => items.filter(one => one.ref.id !== id)
  const given = extra('getSimilarSongs', { id, count: limit })
  const items = others(tracks(given && given.similarSongs && given.similarSongs.song))
  if (items.length) return items.slice(0, limit)
  const song = songOf(id), seen = new Set()
  const pool = []
  if (genres(song)[0]) pool.push(...tracks((ask('getRandomSongs', { size: limit, genre: genres(song)[0] }).randomSongs || {}).song))
  if (pool.length < limit && text(song.artist)) pool.push(...tracks(searchThree(text(song.artist), { songCount: 20 }).song))
  if (pool.length < limit) pool.push(...tracks((ask('getRandomSongs', { size: limit }).randomSongs || {}).song))
  return others(pool).filter(one => !seen.has(one.ref.id) && seen.add(one.ref.id)).slice(0, limit)
}

// ---- 浏览 ----

const ALBUM_SORTS = [['newest', t('newest', '最近添加')], ['recent', t('recent', '最近播放')], ['frequent', t('frequent', '最常播放')], ['random', t('random', '随机')], ['starred', t('starred', '收藏的')], ['highest', t('highest', '评分最高')],
  ['alphabeticalByName', t('by_name', '按名称')], ['alphabeticalByArtist', t('by_artist', '按歌手')]]
const LIVELY = ['random', 'recent', 'frequent', 'starred', 'highest'] // 听一首、点一下就变的，不能存久

function option(pairs) { return pairs.map(([value, label]) => ({ value, label })) }

function albumList(type, size, offset, genre) {
  return list((ask('getAlbumList2', { type, size, offset, genre }).albumList2 || {}).album)
}

function starred() { return ask('getStarred2').starred2 || {} }

function browseAlbums(q) {
  const picked = q.filters || {}, sort = ALBUM_SORTS.some(([value]) => value === picked.sort) ? picked.sort : 'newest'
  const got = picked.genre ? albumList('byGenre', q.limit, offsetOf(q.cursor), picked.genre) : albumList(sort, q.limit, offsetOf(q.cursor))
  const data = paged(albums(got), got.length, q)
  if (sort === 'random' && !picked.genre) delete data.next // 每一页都是重新抽的，接着翻会重复
  if (!q.cursor) {
    data.filters = [{ key: 'sort', label: t('sort', '排列'), value: sort, options: option(ALBUM_SORTS) }]
    const named = attempt('getGenres')
    const styles = list(named && named.genres && named.genres.genre).map(one => [text(one.value), Number(one.albumCount) || 0])
      .filter(([name, count]) => name && count).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([name]) => [name, name])
    if (styles.length > 1) data.filters.push({ key: 'genre', label: t('genre', '风格'), value: picked.genre || '', options: option([['', t('all_genres', '全部风格')], ...styles]) })
  }
  return page(data, sort === 'random' ? 0 : LIVELY.includes(sort) ? MINUTE : 5 * MINUTE)
}

function browseArtists(q) {
  const kind = q.filters && q.filters.kind === 'starred' ? 'starred' : 'all'
  const items = kind === 'starred' ? artists(starred().artist)
    : artists(list((ask('getArtists').artists || {}).index).flatMap(group => list(group.artist)))
  const data = slice(items, q)
  if (!q.cursor) data.filters = [{ key: 'kind', label: t('show', '显示'), value: kind, options: option([['all', t('all', '全部')], ['starred', t('starred', '收藏的')]]) }]
  return page(data, kind === 'starred' ? MINUTE : 10 * MINUTE)
}

function browseTracks(q) {
  // 空的搜索词返回全部歌曲，只有 Navidrome 这样做，别的会报错或返回空的。
  const kinds = [['random', t('random', '随机')], ['starred', t('starred', '收藏的')], ['all', t('all', '全部')]]
  const kind = kinds.some(([value]) => value === (q.filters || {}).kind) ? q.filters.kind : 'random'
  let data
  if (kind === 'starred') data = slice(tracks(starred().song), q)
  else if (kind === 'all') {
    const got = list(searchThree('""', { songCount: q.limit, songOffset: offsetOf(q.cursor) }).song)
    data = paged(tracks(got), got.length, q)
  } else data = { items: tracks((ask('getRandomSongs', { size: q.limit }).randomSongs || {}).song) }
  if (!q.cursor) data.filters = [{ key: 'kind', label: t('show', '显示'), value: kind, options: option(server.type.toLowerCase() === 'navidrome' ? kinds : kinds.slice(0, 2)) }]
  return page(data, kind === 'all' ? 5 * MINUTE : kind === 'starred' ? MINUTE : 0)
}

function home() {
  const sections = []
  let failure
  const add = (title, layout, load, more) => {
    try {
      const items = load()
      if (items.length) sections.push(compact({ title, layout, items, more }))
    } catch (e) {
      if (!e.missing) failure = failure || e
    }
  }
  const shelf = (title, sort) => add(title, 'cards', () => albums(albumList(sort, 20, 0)), { node: 'albums', filters: { sort } })
  shelf(t('new_albums', '最近添加的专辑'), 'newest')
  add(t('random_songs', '随机歌曲'), 'tracks', () => tracks((ask('getRandomSongs', { size: 12 }).randomSongs || {}).song), { node: 'tracks', filters: { kind: 'random' } })
  shelf(t('top_albums', '最常播放的专辑'), 'frequent')
  shelf(t('played_albums', '最近播放的专辑'), 'recent')
  add(t('starred_songs', '收藏的歌曲'), 'tracks', () => tracks(starred().song).slice(0, 12), { node: 'tracks', filters: { kind: 'starred' } })
  add(t('playlists', '歌单'), 'cards', () => playlists((ask('getPlaylists').playlists || {}).playlist).slice(0, 20), { node: 'playlists' })
  if (!sections.length && failure) throw failure
  return done({ sections }, 5 * MINUTE)
}

function browse(q) {
  switch (q.node) {
    case 'home': return home()
    case 'albums': return browseAlbums(q)
    case 'artists': return browseArtists(q)
    case 'tracks': return browseTracks(q)
    case 'playlists': return page(slice(playlists((ask('getPlaylists').playlists || {}).playlist), q), 2 * MINUTE)
  }
  throw fail('unsupported', t('no_entry', '没有这个入口'))
}

// ---- 播放 ----

const LOWER = {
  mp3: [['high', 320], ['standard', 192], ['low', 96]],
  opus: [['high', 192], ['standard', 128], ['low', 64]],
  none: [],
}
const OUTPUT = { mp3: { container: 'mp3', codec: 'mp3' }, opus: { container: 'ogg', codec: 'opus' } }

// lowerThan 列出服务器能转出来的几档：只往低了转，把 128k 的转成 320k 没有意义。
function lowerThan(spec) {
  const own = RANK.indexOf(tierOf(spec))
  return (LOWER[config.transcode] || LOWER.mp3).filter(([tier, kbps]) => RANK.indexOf(tier) < own && (LOSSLESS.includes(spec.s) || kbps < spec.b))
}

// tiersOf 里 24 位的文件把「无损」也列上：要无损时给的就是它。不列的话，FYMS 会以为没有无损，拿低一档的来放。
function tiersOf(spec) {
  const own = tierOf(spec)
  return [...lowerThan(spec).map(([tier]) => tier).reverse(), ...own === 'hires' ? ['lossless'] : [], own]
}

function labelOf(spec) {
  const name = { aif: 'AIFF', m4a: 'AAC', m4b: 'AAC', mp4: 'AAC', oga: 'OGG', opus: 'Opus' }[spec.s] || spec.s.toUpperCase() || t('original', '原文件')
  if (LOSSLESS.includes(spec.s)) return spec.d > 16 || spec.r > 48000 ? name + ' ' + (spec.d || 16) + '/' + Math.round(spec.r / 100) / 10 : name
  return spec.b ? name + ' ' + spec.b + 'k' : name
}

function resolve(q) {
  const id = q.ref.id, exclude = q.exclude || []
  let spec
  // hint 里的规格可能是旧的：试过不行就重新问一次。
  if (!exclude.length && q.hint) try { spec = JSON.parse(q.hint) } catch (e) { /* 看不懂就重新问 */ }
  if (!spec || !spec.s || !spec.z) spec = file(songOf(id))
  const own = tierOf(spec), format = LOWER[config.transcode] ? config.transcode : 'mp3'
  const keep = { store: 'disk', maxAgeSec: 30 * DAY }
  // 文件换过以后大小会变，key 里带上它，旧的缓存就不会当成新的用。
  const raw = compact({
    key: 'raw_' + spec.z, tier: own, label: labelOf(spec), url: address('stream', { id, format: 'raw' }), cache: keep,
    media: compact({
      container: CONTAINERS[spec.s] || spec.s, codec: CODECS[spec.s] || spec.s, bitrate: spec.b * 1000 || undefined, sampleRate: spec.r || undefined,
      bitDepth: LOSSLESS.includes(spec.s) && spec.d || undefined, channels: spec.c || undefined, size: spec.z || undefined, durationMs: spec.t * 1000 || undefined,
    }),
    gain: spec.g ? compact({ trackDb: spec.g, peak: spec.k }) : undefined,
  })
  const lower = lowerThan(spec).map(([tier, kbps]) => ({
    key: format + '_' + kbps + '_' + spec.z, tier, label: (format === 'opus' ? 'Opus ' : 'MP3 ') + kbps + 'k', cache: keep,
    url: address('stream', { id, format, maxBitRate: kbps }), media: { ...OUTPUT[format], bitrate: kbps * 1000, durationMs: spec.t * 1000 },
  }))
  const available = [raw, ...lower].map(one => compact({ key: one.key, tier: one.tier, label: one.label, size: one.media.size }))
  const want = RANK.indexOf(q.tier) < 0 ? RANK.length : RANK.indexOf(q.tier)
  const fits = one => RANK.indexOf(one.tier) <= want
  // 要无损而文件是 24 位的，给原文件，不能给转出来的 MP3。转码的都试过不行，也给原文件。
  let variants = [raw, ...lower].filter(fits)
  if (!fits(raw) && (want >= RANK.indexOf('lossless') || !variants.some(one => !exclude.includes(one.key)))) variants = [raw]
  return { ok: true, data: { variants, available, hint: JSON.stringify(spec) } }
}

// ---- 歌词 ----

const ROLES = { main: 'original', translation: 'translation', pronunciation: 'romanization' }

function lyrics(q) {
  const given = attempt('getLyricsBySongId', { id: q.ref.id, enhanced: true })
  const docs = structured(list(given && given.lyricsList && given.lyricsList.structuredLyrics))
  if (docs.length || given && server.open) return lyricsDone(docs)
  // 老接口只能按歌名和歌手找，返回一整段文字，里面可能是带时间的 LRC。
  const song = songOf(q.ref.id)
  const old = attempt('getLyrics', { artist: text(song.artist), title: text(song.title) })
  const words = text(old && old.lyrics && old.lyrics.value)
  return lyricsDone(words ? [{ role: 'original', timing: /^\s*\[\d+:\d+/m.test(words) ? 'line' : 'none', lrc: words }] : [])
}

function lyricsDone(documents) { return { ok: true, data: { documents }, cache: { store: 'disk', maxAgeSec: documents.length ? 7 * DAY : HOUR } } }

// structured 每种角色取一份：有同步的不要没同步的，没写种类的老服务器只有原文。
function structured(entries) {
  const best = {}
  for (const entry of entries) {
    const role = ROLES[entry.kind || 'main'], doc = role && convert(entry, role)
    if (doc && (!best[role] || !entry.synced < !best[role].synced)) best[role] = { doc, synced: !!entry.synced }
  }
  return Object.keys(best).map(role => best[role].doc)
}

function convert(entry, role) {
  const lang = /^(xxx|und)$/.test(text(entry.lang)) ? undefined : text(entry.lang)
  const rows = list(entry.line)
  if (!entry.synced) {
    const words = rows.map(row => text(row.value)).join('\n').trim()
    return words ? compact({ role, lang, timing: 'none', lrc: words }) : undefined
  }
  // offset 是正数时歌词要提前，和 FYMS 的方向相反。
  const offset = Number(entry.offset) || 0, at = value => Math.max(0, Math.round(Number(value) - offset))
  const cues = list(entry.cueLine).filter(cue => list(cue.cue).length)
  const lines = cues.length ? cues.map(cue => karaoke(cue, at)) : rows.map(row => compact({ startMs: at(row.start), endMs: row.end ? at(row.end) : undefined, text: String(row.value || '') }))
  return lines.length ? compact({ role, lang, timing: cues.length ? 'word' : 'line', lines }) : undefined
}

function karaoke(line, at) {
  const words = list(line.cue).map((cue, i, all) => {
    const start = at(cue.start), end = cue.end ? at(cue.end) : all[i + 1] ? at(all[i + 1].start) : line.end ? at(line.end) : 0
    return { startMs: start, durationMs: end > start ? end - start : 300, text: String(cue.value || '') } // 没说到哪里结束的，给一个字的时间
  })
  return compact({ startMs: line.start === undefined ? words[0].startMs : at(line.start), endMs: line.end ? at(line.end) : undefined, text: String(line.value || ''), words })
}

// ---- 封面和测试 ----

// image 在下载前补上登录信息。只认自己给出去的那种地址；服务器换了地址，用现在的。
function image(q) {
  const id = /\/rest\/getCoverArt\?(?:.*&)?id=([^&]+)/.exec(q.url)
  if (!id) return { ok: true, data: { url: q.url } }
  return { ok: true, data: { url: address('getCoverArt', { id: decodeURIComponent(id[1]), size: 800 }) } }
}

function test() {
  ask('ping')
  const name = server.type ? server.type[0].toUpperCase() + server.type.slice(1) : t('server_name', 'Subsonic 服务器'), about = name + (server.version ? ' ' + server.version.replace(/\s*\(.*\)$/, '') : '')
  if (!albumList('newest', 1, 0).length) return { ok: true, data: { message: t('connected_empty', '连接正常：{server}。服务器里还没有专辑，或者这个用户看不到', { server: about }) } }
  return { ok: true, data: { message: t('connected', '连接正常：{server}', { server: about }) } }
}

definePlugin({ music: { search, searchAll, match, get, children, browse, resolve, lyrics, image }, test })
