// Jellyfin / Emby 音乐库。地址、用户和密钥由管理员配置，目录和封面中不保存认证信息。

// 给人看的话用 t(代码, 原文, 参数) 写，译文在 plugin.json 的 i18n 里。旧版 FYMS 没有 fyms，只显示原文。
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => [].concat(values[name]).join('、')) : fyms.t

const types = { track: 'Audio', album: 'MusicAlbum', artist: 'MusicArtist', playlist: 'Playlist' }
const nodes = { tracks: 'track', albums: 'album', artists: 'artist', playlists: 'playlist' }
const text = value => value == null ? '' : String(value).trim()
const list = value => Array.isArray(value) ? value : []
const base = text(config.url).replace(/[?#].*$/, '').replace(/\/web(?:\/.*)?$/i, '').replace(/\/+$/, '')
const fields = 'Genres,ItemCounts,ChildCount,MediaSources'
const goodID = id => /^[0-9a-z_-]{1,128}$/i.test(text(id))
function fail(code, message) { throw Object.assign(new Error(message), { code }) }
function idOf(value) {
  if (!goodID(value)) fail('invalid_request', t('bad_id', '内容编号无效'))
  return text(value)
}

function ok(data, age) {
  return { ok: true, data, cache: age ? { store: 'memory', maxAgeSec: age } : { store: 'none', maxAgeSec: 0 } }
}

function compact(obj) {
  for (const key of Object.keys(obj)) {
    const v = obj[key]
    if (v == null || v === '' || Array.isArray(v) && !v.length) delete obj[key]
  }
  return obj
}

function headers() {
  const token = text(config.api_key)
  if (!token || /[\s"\\]/.test(token)) fail('invalid_config', t('check_key', '请检查 API 密钥或用户令牌'))
  if (!/^https?:\/\/[^/@\s]+(?:\/|$)/i.test(base)) fail('invalid_config', t('check_url', '请检查服务器地址'))
  return { Authorization: 'MediaBrowser Client="FYMS", Device="Music", DeviceId="fyms-music", Version="1.0", Token="' + token + '"', 'X-Emby-Token': token }
}

function address(path, args) {
  const query = Object.keys(args || {}).filter(k => args[k] !== undefined && args[k] !== '')
    .map(k => encodeURIComponent(k) + '=' + encodeURIComponent(args[k])).join('&')
  return base + path + (query ? '?' + query : '')
}

function ask(path, args, optional) {
  const response = http.fetch(address(path, args), { headers: headers(), timeoutMs: 7000 })
  const status = response.status
  if (optional && [204, 404, 405, 501].includes(status)) return null
  if (status === 401) fail('invalid_config', t('bad_key', '密钥或令牌无效，请检查设置'))
  if (status === 403) fail('forbidden', t('refused', '没有权限读取，请检查账号的音乐库权限'))
  if (status === 429) fail('rate_limited', t('too_often', '请求太频繁，请稍后再试'))
  if (status === 404 && /^\/Users\/[^/]+\/Items\/[^/]+$/.test(path)) fail('not_found', t('gone', '找不到这项内容'))
  if (status !== 200) fail('unavailable', t('unavailable', '服务器暂时无法提供内容'))
  try {
    const data = JSON.parse(response.body)
    if (data && typeof data === 'object') return data
  } catch (_) { /* 只给出固定提示，不回显服务器返回的内容 */ }
  fail('unavailable', t('incomplete', '服务器返回的内容不完整，请检查地址'))
}

// API 密钥不对应某个用户，按指定账号浏览；个人令牌可直接取本人。
let current
function user() {
  if (current) return current
  const name = text(config.username)
  const cacheKey = 'user:' + crypto.sha256([base, name, config.api_key].join('\n'))
  const saved = store.get(cacheKey)
  if (goodID(saved)) return (current = saved)
  let account
  if (!name) account = ask('/Users/Me')
  else {
    const users = ask('/Users')
    if (!Array.isArray(users)) fail('unavailable', t('no_users', '读取用户列表失败'))
    account = users.find(u => text(u.Name).toLowerCase() === name.toLowerCase()) || users.find(u => text(u.Id) === name)
  }
  if (!account || !goodID(account.Id)) fail('invalid_config', t('check_user', '请检查用户名或用户编号'))
  current = text(account.Id)
  store.set(cacheKey, current, 600)
  return current
}

function cover(id) {
  if (goodID(id)) return { url: address('/Items/' + id + '/Images/Primary', { maxWidth: 800 }) }
}

function image(q) {
  // 只从旧地址取编号。即使输入的域名不可信，认证头也只发往配置的服务器。
  const match = /\/Items\/([a-z0-9_-]+)\/Images\/Primary(?:\?|$)/i.exec(q.url)
  if (!match) fail('invalid_request', t('bad_cover', '封面地址无效'))
  return ok({ ...cover(idOf(match[1])), headers: headers() })
}

function credits(item) {
  const people = list(item.ArtistItems).length ? item.ArtistItems : item.AlbumArtists
  const named = list(people).filter(p => text(p.Name)).map(p => compact({ name: text(p.Name), id: goodID(p.Id) ? text(p.Id) : undefined }))
  if (named.length) return named
  const names = list(item.Artists).map(text).filter(Boolean)
  return (names.length ? names : [text(item.AlbumArtist)].filter(Boolean)).map(name => ({ name }))
}

function media(item) {
  const source = list(item.MediaSources)[0] || {}
  const stream = list(source.MediaStreams || item.MediaStreams).find(s => s.Type === 'Audio') || {}
  const format = text(source.Container || item.Container).split(',')[0].toLowerCase()
  const codec = text(stream.Codec).toLowerCase() || ({ m4a: 'aac', opus: 'opus', ogg: 'vorbis', wav: 'pcm' }[format] || format)
  return compact({
    container: format === 'opus' ? 'ogg' : format, codec,
    durationMs: Math.round(Number(item.RunTimeTicks || source.RunTimeTicks) / 10000) || undefined,
    size: Number(source.Size || item.Size) || undefined, bitrate: Number(stream.BitRate || source.Bitrate || item.Bitrate) || undefined,
    sampleRate: Number(stream.SampleRate) || undefined, channels: Number(stream.Channels) || undefined, bitDepth: Number(stream.BitDepth) || undefined,
  })
}

function tier(m) {
  if (/^(flac|alac|wav|ape|wavpack|dsd|pcm)/.test(m.codec)) return m.bitDepth > 16 || m.sampleRate > 48000 ? 'hires' : 'lossless'
  return m.bitrate >= 224000 ? 'high' : m.bitrate && m.bitrate < 112000 ? 'low' : 'standard'
}

function entity(item, type) {
  if (!goodID(item.Id) || !text(item.Name)) return
  if (item.Type && item.Type !== types[type]) return
  if (type === 'playlist' && item.MediaType && item.MediaType !== 'Audio') return
  const id = text(item.Id)
  const picture = item.ImageTags && item.ImageTags.Primary ? id : item.AlbumId || id
  const result = { ref: { type, id }, title: text(item.Name), cover: cover(picture), genres: list(item.Genres).map(text).filter(Boolean),
    releaseDate: item.ProductionYear ? text(item.ProductionYear) : undefined }
  if (type === 'track' || type === 'album') result.artists = credits(item)
  if (type === 'album' || type === 'playlist') result.trackCount = Number(item.ChildCount) || undefined
  if (type === 'artist') result.albumCount = Number(item.AlbumCount) || undefined
  if (type === 'track') {
    const info = media(item), quality = tier(info)
    Object.assign(result, {
      album: text(item.Album) ? compact({ title: text(item.Album), id: goodID(item.AlbumId) ? text(item.AlbumId) : undefined, cover: cover(item.AlbumId) }) : undefined,
      durationMs: info.durationMs, trackNo: item.IndexNumber, discNo: item.ParentIndexNumber,
      tiers: quality === 'hires' ? ['lossless', 'hires'] : [quality], hint: JSON.stringify(info),
    })
  }
  return compact(result)
}

// 新版 Jellyfin 仅提供 /Items，旧服务器的详情放在 /Users/{id}/Items。
function library(id, params) {
  const uid = user(), suffix = id ? '/' + idOf(id) : ''
  const args = { ...params, UserId: uid }
  const modern = ask('/Items' + suffix, args, true)
  if (modern) return modern
  return ask('/Users/' + uid + '/Items' + suffix, args)
}

function items(type, q, params, playlist) {
  if (!Object.hasOwnProperty.call(types, type)) fail('unsupported', t('no_type', '不支持这种内容'))
  const from = Math.max(0, parseInt(q.cursor, 10) || 0), limit = q.limit || 30
  const uid = user()
  const path = playlist ? '/Playlists/' + idOf(playlist) + '/Items' : type === 'artist' ? '/Artists' : ''
  // /Artists 按作品类型筛选，填 MusicArtist 会把有歌的歌手也排掉。
  const filter = playlist ? {} : { Recursive: true, IncludeItemTypes: type === 'artist' ? 'Audio' : types[type], SortBy: 'SortName', SortOrder: 'Ascending' }
  const args = { UserId: uid, ...filter, Fields: fields, StartIndex: from, Limit: limit, EnableTotalRecordCount: true, ...params }
  const data = path ? ask(path, args) : library('', args)
  if (!Array.isArray(data.Items)) fail('unavailable', t('bad_list', '列表不完整'))
  const result = data.Items.map(item => entity(item, type)).filter(Boolean)
  const next = from + data.Items.length, total = data.TotalRecordCount
  const more = total == null ? data.Items.length >= limit : next < total
  return { items: result, total, next: more && next > from ? String(next) : undefined }
}

function search(q) { return ok(items(q.type, q, { SearchTerm: q.query }), 300) }

function searchAll(q) {
  const data = {}
  for (const node of Object.keys(nodes)) data[node] = items(nodes[node], q, { SearchTerm: q.query }).items
  return ok(data, 300)
}

function detail(id) { return library(idOf(id), { Fields: fields + ',MediaStreams' }) }
function get(q) {
  const result = entity(detail(q.ref.id), q.ref.type)
  if (!result) fail('unavailable', t('no_details', '服务器没有返回完整资料'))
  return ok(result, 600)
}

function children(q) {
  const id = idOf(q.ref.id)
  switch (q.ref.type + ' ' + q.relation) {
    case 'album tracks': return ok(items('track', q, { ParentId: id, SortBy: 'ParentIndexNumber,IndexNumber,SortName' }), 600)
    case 'artist tracks': return ok(items('track', q, { ArtistIds: id }), 600)
    case 'artist albums': return ok(items('album', q, { ArtistIds: id, SortBy: 'ProductionYear,SortName', SortOrder: 'Descending' }), 600)
    case 'playlist tracks': return ok(items('track', q, {}, id), 120)
  }
  fail('unsupported', t('no_list', '不支持这种列表'))
}

function browse(q) {
  if (q.node === 'home') {
    const sections = []
    for (const [node, title] of [['albums', t('newest', '最近添加')], ['tracks', t('new_songs', '新歌')], ['playlists', t('playlists', '歌单')]]) {
      const rows = items(nodes[node], { limit: Math.min(q.limit || 12, 12) }, { SortBy: 'DateCreated', SortOrder: 'Descending' }).items
      if (rows.length) sections.push({ title, items: rows, more: { node } })
    }
    return ok({ sections }, 300)
  }
  return ok(items(nodes[q.node], q, {}), 300)
}

function resolve(q) {
  const id = idOf(q.ref.id)
  let info
  if (q.hint && !list(q.exclude).length) {
    try { info = JSON.parse(q.hint) } catch (_) { /* 旧版资料，重新取 */ }
  }
  if (!info || !info.container || !info.codec) {
    const item = detail(id)
    if (item.Type !== 'Audio') fail('unavailable', t('no_audio', '没有歌曲的音频信息'))
    info = media(item)
  }
  const key = 'raw_' + (info.size || 0)
  const variant = {
    key, tier: tier(info), label: text(info.codec || info.container).toUpperCase() || t('original', '原音质'), media: info,
    url: address('/Audio/' + id + '/stream', { Static: true }), headers: headers(),
    cache: { store: 'disk', maxAgeSec: 30 * 86400 },
  }
  return ok({ variants: list(q.exclude).includes(key) ? [] : [variant], hint: JSON.stringify(info) })
}

function document(track) {
  const role = { Translation: 'translation', Phonetic: 'romanization' }[track.Type] || 'original'
  const lines = list(track.Lines || track.Lyrics).filter(row => text(row.Text || row.Value))
  if (!lines.length) return
  const value = row => text(row.Text || row.Value)
  if (lines.some(row => row.Start != null || row.StartTicks != null)) {
    return { role, timing: 'line', lines: lines.map(row => ({
      startMs: Math.max(0, Math.round(Number(row.Start ?? row.StartTicks ?? 0) / 10000)), text: value(row),
    })) }
  }
  return { role, timing: 'none', lrc: lines.map(value).join('\n') }
}

// Emby 把歌词作为字幕流，版本号和流序号来自本次详情，不跟随资料里的外部地址。
function lyricStream(song, id) {
  const source = list(song.MediaSources)[0] || {}
  const streams = list(source.MediaStreams).length ? source.MediaStreams : song.MediaStreams
  const stream = list(streams).find(s => s.Type === 'Subtitle' && /^(lrc|txt|text)$/i.test(text(s.Codec)))
  if (!stream || !Number.isInteger(stream.Index) || stream.Index < 0) return []
  const version = idOf(source.Id || id)
  const result = ask('/Items/' + id + '/' + version + '/Subtitles/' + stream.Index + '/Stream.js', {}, true)
  const lines = list(result && result.TrackEvents).map(event => ({
    Text: event.Text, Start: event.StartPositionTicks,
  }))
  return [document({ Lines: lines })].filter(Boolean)
}

function lyrics(q) {
  const id = idOf(q.ref.id)
  const data = ask('/Audio/' + id + '/Lyrics', {}, true)
  let documents = []
  if (data) documents = (data.Tracks || [data]).map(document).filter(Boolean)
  // 部分 Emby 版本把歌词放在歌曲详情里。
  if (!documents.length) {
    const song = detail(id)
    const words = typeof song.Lyrics === 'string' ? text(song.Lyrics) : ''
    if (words) documents.push({ role: 'original', timing: /^\s*\[\d+:\d+/m.test(words) ? 'line' : 'none', lrc: words })
    else if (Array.isArray(song.Lyrics)) documents = [document(song)].filter(Boolean)
    if (!documents.length) documents = lyricStream(song, id)
  }
  return { ok: true, data: { documents }, cache: { store: 'disk', maxAgeSec: documents.length ? 7 * 86400 : 3600 } }
}

function test() {
  const page = items('track', { limit: 1 }, {})
  return ok({ message: page.items.length ? t('connected', '连接正常，可以读取歌曲') : t('connected_empty', '连接正常，账号还看不到歌曲') })
}

definePlugin({ music: { search, searchAll, get, children, browse, resolve, lyrics, image }, test })
