import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../plugins/jellyfin/main.js', import.meta.url), 'utf8')
const track = { Id: '12', Type: 'Audio', Name: '风铃', Album: '晴空', AlbumId: '20',
  ArtistItems: [{ Id: '40', Name: '北风' }], RunTimeTicks: 1234500000,
  MediaSources: [{ Container: 'flac', Size: 12000, Path: '/private/recording', MediaStreams: [{ Type: 'Audio', Codec: 'flac', BitDepth: 24 }] }] }

function setup(reply) {
  const token = randomUUID()
  const config = { url: 'https://music.example.com/emby/web/index.html', username: 'reader', api_key: token }
  const http = { fetch(url, { headers }) {
    assert.ok(!url.includes(token) && headers['X-Emby-Token'] === token)
    const { pathname, searchParams } = new URL(url)
    assert.ok(pathname.startsWith('/emby/'))
    if (pathname === '/emby/Users') return { status: 200, body: JSON.stringify([{ Id: '1', Name: 'Reader' }]) }
    if (/^\/emby\/Items(?:\/\d+)?$/.test(pathname)) return { status: 404, body: '' }
    const [status, result] = reply(pathname.slice(5), searchParams)
    return { status, body: JSON.stringify(result) }
  } }
  let music
  runInNewContext(source, { config, http, crypto: { sha256: s => createHash('sha256').update(s).digest('hex') },
    store: new Map(), definePlugin: p => { music = p.music } })
  return { music, token }
}

test('Emby 子路径、用户、分页和原音频', () => {
  const { music, token } = setup((path, args) => {
    assert.equal(path, '/Users/1/Items')
    assert.equal(args.get('StartIndex'), '2')
    assert.equal(args.get('SearchTerm'), '风 & 晴')
    return [200, { Items: [track], TotalRecordCount: 5 }]
  })
  const page = music.search({ query: '风 & 晴', type: 'track', cursor: '2', limit: 1 }).data
  assert.equal(page.next, '3')
  assert.ok(!JSON.stringify(page).includes(token) && !JSON.stringify(page).includes('/private'))
  const song = page.items[0]
  assert.equal(song.durationMs, 123450)
  assert.equal(song.artists[0].name, '北风')
  const file = music.resolve(song).data.variants[0]
  assert.equal(file.tier, 'hires')
  assert.equal(file.url, 'https://music.example.com/emby/Audio/12/stream?Static=true')
  assert.ok(file.headers['X-Emby-Token'] === token)
  const image = music.image({ url: song.cover.url.replace('music.example.com', 'other.example.com') }).data
  assert.equal(image.url, 'https://music.example.com/emby/Items/20/Images/Primary?maxWidth=800')
  assert.ok(image.headers['X-Emby-Token'] === token)
})

test('歌单保序，歌词接口缺失时取详情，服务故障不当下架', () => {
  const { music } = setup(path => {
    if (path === '/Playlists/7/Items') return [200, { Items: [track, track], TotalRecordCount: 2 }]
    if (path === '/Audio/12/Lyrics') return [404, null]
    if (path === '/Users/1/Items/12') return [200, { ...track, Lyrics: '[00:01.00]测试文本' }]
    return [503, null]
  })
  assert.equal(music.children({ ref: { type: 'playlist', id: '7' }, relation: 'tracks' }).data.items.length, 2)
  assert.equal(music.lyrics({ ref: { id: '12' } }).data.documents[0].timing, 'line')
  assert.throws(() => music.get({ ref: { type: 'track', id: '13' } }), { code: 'unavailable' })
})

test('歌手列表只看音频作品', () => {
  const { music } = setup((path, args) => {
    assert.equal(path, '/Artists')
    assert.equal(args.get('IncludeItemTypes'), 'Audio')
    return [200, { Items: [{ Id: '40', Name: '北风', Type: 'MusicArtist' }], TotalRecordCount: 1 }]
  })
  assert.equal(music.search({ type: 'artist', query: '北风', limit: 5 }).data.items[0].title, '北风')
})

test('Emby 按版本和流序号取歌词', () => {
  const { music } = setup(path => {
    if (path === '/Audio/12/Lyrics') return [404, null]
    if (path === '/Users/1/Items/12') return [200, { ...track, MediaSources: [{ Id: 'source_23', MediaStreams: [{ Type: 'Subtitle', Codec: 'lrc', Index: 2 }] }] }]
    assert.equal(path, '/Items/12/source_23/Subtitles/2/Stream.js')
    return [200, { TrackEvents: [{ Text: '测试', StartPositionTicks: 20000000 }] }]
  })
  assert.equal(music.lyrics({ ref: { id: '12' } }).data.documents[0].lines[0].startMs, 2000)
})

test('新旧两种逐行歌词', () => {
  for (const body of [{ Lyrics: [{ Text: '测试', Start: 10000000 }] }, { Tracks: [{ Type: 'Main', Lines: [{ Text: '测试', Start: 10000000 }] }] }]) {
    const { music } = setup(() => [200, body])
    assert.equal(music.lyrics({ ref: { id: '12' } }).data.documents[0].lines[0].startMs, 1000)
  }
})
