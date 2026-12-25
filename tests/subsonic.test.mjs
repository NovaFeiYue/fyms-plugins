import assert from 'node:assert/strict'
import test from 'node:test'
import { failure, load } from './host.mjs'

const open = answers => load('subsonic', { config: { url: 'https://music.example.com', auth: 'apikey', api_key: 'k' }, hosts: ['music.example.com'], reply: ({ url }) => {
  const method = (/\/rest\/(\w+)/.exec(url) || [])[1]
  return { body: { 'subsonic-response': { status: 'ok', ...answers[method] } } }
} })
const kids = (plugin, type) => plugin.data('music.children', { ref: { type, id: '1' }, relation: 'tracks', limit: 50 })

test('回答里少了歌是暂时取不到，空的歌单照样是空的', () => {
  const song = { id: 's', title: '夜航', suffix: 'mp3' }
  for (const playlist of [undefined, { id: '1', name: 'x', songCount: 3 }]) assert.equal(failure(() => kids(open({ getPlaylist: { playlist } }), 'playlist')).code, 'unavailable')
  for (const album of [undefined, { id: '1', name: 'x', songCount: 3, song: [] }]) assert.equal(failure(() => kids(open({ getAlbum: { album } }), 'album')).code, 'unavailable')
  assert.deepEqual(kids(open({ getPlaylist: { playlist: { id: '1', name: 'x', songCount: 0 } } }), 'playlist').items, [])
  assert.equal(kids(open({ getPlaylist: { playlist: { id: '1', name: 'x', songCount: 1, entry: song } } }), 'playlist').items.length, 1, '只有一首时有的服务器不给数组')
})
