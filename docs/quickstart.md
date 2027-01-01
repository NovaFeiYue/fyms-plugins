# 编写第一个插件

插件由清单文件 `plugin.json` 和代码文件 `main.js` 组成，都是文本文件，不需要安装依赖，也没有构建步骤。本页以弹幕插件为例，介绍从创建到发布新版本的完整流程。刮削源、备份存储和在线源插件的开发步骤相同。

## 准备开发环境

- Docker：用 FYMS 镜像中的命令行工具检查、调试和打包插件，不用启动 FYMS 服务和数据库。
- 代码编辑器：推荐使用 VS Code，它会读取模板中的类型文件，提供代码补全。
- Python 3：仅在使用模板自带的示例数据调试时使用。

定义一个命令别名，后续步骤都会用到：

```bash
fp() { docker run --rm -it --user "$(id -u):$(id -g)" --network host -v "$PWD:/work" -w /work novafeiyue/fyms:sha-c8dc967@sha256:cef7f3e3c90b2451de2777af5032c3e2e0d605afc76ebd2845b5632a8a04226b plugin "$@"; }
```

在 Windows 的 PowerShell 中使用：

```powershell
function fp { docker run --rm -it -v "${PWD}:/work" -w /work novafeiyue/fyms:sha-c8dc967@sha256:cef7f3e3c90b2451de2777af5032c3e2e0d605afc76ebd2845b5632a8a04226b plugin @args }
```

运行 `fp help`，输出「用法：fyms plugin」表示设置成功。

示例和仓库的自动检查用的是同一个镜像，配置在 `.github/config.sh` 里。`@sha256:` 后面是多平台镜像的摘要，即使标签指向了新版本，拉取的仍是这里指定的版本。

## 1. 复制模板

模板位于 [templates](../templates/) 目录：

| 目录 | 用途 |
| --- | --- |
| `danmaku` | 弹幕来源 |
| `metadata` | 刮削源 |
| `backup` | 备份存储 |
| `source` | 在线源 |

在 [fyms-plugins](https://github.com/NovaFeiYue/fyms-plugins) 仓库根目录执行以下命令。保留目录结构，编辑器就能找到类型文件。

```bash
cp -r templates/danmaku plugins/my-danmaku
```

## 2. 修改清单

打开 `plugins/my-danmaku/plugin.json`，至少修改以下字段：

| 字段 | 说明 |
| --- | --- |
| `id` | 插件的唯一标识，建议以自己的名字开头，例如 `zhangsan.danmaku`。只能使用小写字母、数字和连字符，各段用点分隔。发布后不能修改，修改后会被视为另一个插件 |
| `name`、`description`、`author` | 显示给用户的名称、说明和作者 |
| `permissions.http` | 插件需要访问的网站和原因。未声明的网站无法访问。用户在 `url` 类型的设置中填写的地址不需要声明 |

然后把 `icon.png` 替换为自己的图标，格式要求见[接口参考](./api.md#图标)。

## 3. 调试

模板的 `sample/` 目录中有示例数据。打开一个终端窗口，在本机的 8000 端口提供这些数据：

```bash
python3 -m http.server 8000 -d plugins/my-danmaku/sample
```

Windows 上没有 `python3` 命令时，使用 `py`。

在插件目录中新建 `settings.local.json`，内容相当于用户在设置页面填写的值。这个文件不会打包到插件中。如果其中包含密钥，不要提交到代码仓库：

```json
{ "catalog": "http://127.0.0.1:8000/catalog.json" }
```

在 Windows 和 macOS 上，容器中的 `127.0.0.1` 不指向主机，要改为 `http://host.docker.internal:8000/catalog.json`。

启动调试。示例数据在本机上，因此用 `-lan` 允许访问内网：

```bash
fp dev plugins/my-danmaku -lan
```

输入方法名和参数即可调用。扩展点的方法写成「扩展点.方法」，顶层方法直接写方法名：

```text
> test
{
  "message": "连接正常，目录里有 1 部作品",
  "message_i18n": { "code": "plugin.text", "texts": {
    "en": "Connected. The catalog has 1 title.",
    "zh-TW": "連線正常，目錄裡有 1 部作品"
  } }
}
> danmaku.match {"title":"示例剧","season":1,"episode":1}
> danmaku.search {"keyword":"示例"}
> danmaku.episodes {"workId":"demo"}
> danmaku.fetch {"episodeId":"demo-1.xml"}
```

修改代码后不用重新启动，再次调用时会使用新的代码。`log(...)` 的输出也会显示在这里。`store` 中的数据只在本次调试期间有效，退出后清空。

- 请求的网址不显示 `?` 之后的内容，因为其中可能包含密钥。显示的耗时包括限速排队的时间。
- 返回值的字段不正确时会显示说明。「错误」表示 FYMS 无法读取返回值，会按调用失败处理；「提醒」表示部分内容会被忽略。

只调用一次时，使用 `-call` 和 `-args`，完成后自动退出，调用失败时退出码为 1。`-timeout` 设置单次调用的超时时间，默认 20 秒。

```bash
fp dev plugins/my-danmaku -lan -call danmaku.fetch -args '{"episodeId":"demo-1.xml"}'
```

## 4. 编写代码

保留模板的四个方法。先修改 `match` 的匹配条件，再用上一节的命令确认返回的 `id` 能传给 `fetch`。`test` 调用 `fyms.t` 返回连接结果，`fp dev` 会同时显示 `message` 和 `message_i18n`。见[多种语言](./api.md#多种语言)。

编写时有三个常见的错误：

1. **混淆「没有结果」和「请求失败」。** 没有结果时返回空列表或错误代码 `not_found`，FYMS 会缓存这个结果，一段时间内不再查询。网站无法访问、返回 500 或内容无法解析属于请求失败，应当使用 `unavailable`，FYMS 会稍后重试。
2. **在顶层代码中发送请求。** 每次调用都会重新执行一遍 `main.js`，请求和计算应当放在方法中。用户尚未填写设置时，顶层代码也必须能够正常执行。
3. **使用不存在的函数。** 运行环境中没有 `fetch`、`setTimeout` 和 `require`，可用的函数见[接口参考](./api.md#可用的函数)。`http.fetch` 直接返回结果，不需要 `await`。

## 5. 检查和打包

```bash
fp check plugins/my-danmaku
fp pack plugins/my-danmaku
```

打包后，当前目录中会生成安装包，文件名由 `id` 和版本号组成，例如 `zhangsan.danmaku-1.0.0.fyp`。

在 FYMS 后台打开「系统 → 插件」，点击「安装 .fyp 文件」，选择这个文件。确认需要访问的网站后完成安装，填写设置，然后点击「测试连接」。

不同扩展点在安装后还有以下操作：

| 扩展点 | 安装后的操作 |
| --- | --- |
| `danmaku` | 在插件中添加来源并测试连接。播放本地影片时按配置顺序查询 |
| `metadata` | 自动启用，排在同类数据源的最后。在「设置 → 数据源与优先级」中调整顺序 |
| `backup.target` | 在「系统 → 维护 → 备份与恢复」新建网盘备份时选择它 |
| `source` | 在「在线媒体 → 站点」添加站点，类型选择插件提供的名称 |

## 6. 发布新版本

修改 `plugin.json` 中的 `version`，在 `CHANGELOG.md` 顶部添加 `## 新版本号` 和更新内容，然后重新打包。插件内容有变化时必须修改版本号，FYMS 只根据版本号判断是否需要更新。

要让用户在插件页面直接安装并接收更新，把插件发布到[插件仓库](./repository.md)。

## 离线示例

在当前目录下新建 `demo` 文件夹，把下面两个文件放进去。此示例使用固定数据，演示接口 1.8 的调用格式。它不连接服务、不写入账号或上传备份。示例网址只用于展示返回值。不要把它安装到实际服务器。

### plugin.json

```json
{
  "schema": 1, "id": "example.reference", "version": "1.0.0",
  "name": "API demo", "runtime": "js", "engines": { "host": ">=1.8" },
  "provides": [
    { "type": "danmaku", "api": 1, "options": {} },
    { "type": "metadata", "api": 1, "options": {
      "stableKey": "demo_meta", "label": "Demo", "media": ["movie"],
      "kinds": ["movie"], "lookupKinds": ["tmdb"], "status": true
    } },
    { "type": "backup.target", "api": 1, "options": {} },
    { "type": "ai", "api": 1, "options": {} },
    { "type": "source", "api": 1, "options": {
      "engine": "demo-video", "label": "Demo", "capabilities": ["live_resolve"],
      "fields": [{ "key": "endpoints", "label": "URL", "type": "lines" }]
    } },
    { "type": "music", "api": 1, "options": {
      "stableKey": "demo_audio", "label": "Demo", "types": ["track", "artist", "playlist"],
      "search": ["track"], "mv": { "search": true, "auth": "optional" },
      "browse": [{ "node": "tracks", "label": "Tracks" }],
      "lyrics": { "timing": ["line"], "roles": ["original"] },
      "links": ["files.example.com"],
      "write": ["favorite.track", "playlist.create", "playlist.delete", "playlist.add", "playlist.remove"]
    } },
    { "type": "account", "api": 1, "options": { "label": "Demo", "scopes": ["site"] } }
  ],
  "permissions": { "http": [
    { "hosts": ["files.example.com"], "reason": "Media and backups" },
    { "hosts": ["push.example.com"], "reason": "Sign-in", "ws": true }
  ] },
  "i18n": {
    "zh-CN": { "name": "接口示例", "permissions": { "http": ["媒体与备份", "登录"] },
      "messages": { "ready": "接口 {version}，内容语言 {lang}" } },
    "zh-TW": { "name": "API 示範", "permissions": { "http": ["媒體與備份", "登入"] },
      "messages": { "ready": "API {version}，內容語言 {lang}" } },
    "en": { "name": "API demo", "messages": { "ready": "API {version}, content language {lang}" } }
  }
}
```

### main.js

```js
const ok = data => ({ ok: true, data })
const items = (...items) => ok({ items })
const base = 'https://files.example.com/'
const episode = { id: 'e1', workId: 'w', workTitle: 'Rain', title: 'Rain 1', number: 1 }
const film = { externalId: 'f', name: 'Rain', kind: 'movie' }
const track = { ref: { type: 'track', id: 't' }, title: 'Rain', artists: [{ name: 'Sky' }], mv: 'v' }
const video = { ref: { type: 'mv', id: 'v' }, title: 'Rain', artists: track.artists }
const written = q => ok({ done: q.items.map(item => item.ref.id) })
const expired = () => ok({ step: 'failed', message: 'Expired', expired: true })

definePlugin({
  test(q, ctx) {
    return ok({ message: fyms.t('ready', 'API {version}, content language {lang}',
      { version: ctx.host, lang: ctx.language || 'zh-CN' }) })
  },
  migrate(q) { store.set('schema', q.to); return ok(null) },
  danmaku: {
    match: q => q.title === 'Rain' && q.episode === 1 ? items(episode) : items(),
    search: q => items({ id: 'w', title: 'Rain' }),
    episodes: q => items(episode),
    fetch: q => ok({ comments: [{ timeMs: 800, color: 16777215, text: 'Rain!' }] })
  },
  metadata: {
    search: q => items({ providerId: 'f', title: 'Rain' }),
    get: q => ok({ title: 'Rain', year: 2025 }),
    probe: () => ok({ hit: true }),
    lookup: q => ok({ id: 'f' }),
    status: () => ok({ methods: [] })
  },
  'backup.target': {
    put: q => ok({ uploadId: q.name, request: { url: base + q.name + '.part' } }),
    putDone: q => q.status === 201 ? ok({ remoteId: q.name })
      : { ok: false, error: { code: 'unavailable', message: 'Upload failed' } },
    list: () => items({ remoteId: 'fyms-1.age', name: 'fyms-1.age', size: 16, modifiedAt: 0 }),
    open: q => ok({ request: { url: base + q.remoteId } }),
    remove: q => ok(null)
  },
  ai: {
    models: () => items({ id: 'echo' }),
    chat: q => ok({ text: q.messages[0].content, model: 'echo',
      usage: { input: 0, output: 0 }, finish: 'stop' })
  },
  source: {
    check: q => ok({ ok: true }),
    categories: q => items({ id: '1', name: 'Film' }),
    list: q => ok({ items: [film], end: true }),
    detail: q => ok({ state: 'ok', item: film, playables: [
      { key: 'movie', name: 'Rain', lines: [{ key: 'a', name: 'A', ref: 'f' }] }
    ] }),
    resolve: q => ok({ variants: [{ key: 'a', name: 'A', url: base + 'film.mp4' }] })
  },
  music: {
    search: q => items(q.type === 'mv' ? video : track),
    searchAll: q => ok({ tracks: [track] }),
    suggest: q => items('Rain'),
    hot: () => items({ text: 'Rain' }),
    get: q => ok(q.ref.type === 'mv' ? video : track),
    getTracks: q => items(track),
    children: q => items(q.relation === 'mvs' ? video : track),
    browse: q => items(track),
    image: q => ok({ url: q.url }),
    resolve: q => ok({ variants: [{ key: 's', tier: 'standard', label: 'Standard', url: base + 't.mp3' }] }),
    resolveMv(q) {
      if (q.height < 720 || (q.exclude || []).includes('v720'))
        return ok({ variants: [], denied: { reason: 'other', message: 'No match' } })
      return ok({ variants: [{ key: 'v720', height: 720, url: base + 'v.mp4' }] })
    },
    lyrics: q => ok({ documents: [] }),
    match: q => ok({ results: q.items.map(() => ({ items: [track] })) }),
    parseLink: q => ok({ ref: track.ref }),
    favorite: written, isFavorite: q => ok({ ids: [] }),
    playlistCreate: q => ok({ ref: { type: 'playlist', id: 'p' } }),
    playlistDelete: q => ok(null),
    playlistAdd: written, playlistRemove: written
  },
  account: {
    methods: () => items({ id: 'demo', kind: 'qrcode', label: 'Demo' }),
    start(q, ctx) {
      return ok({ step: 'form', form: [], state: 'first',
        submit: 'Continue', action: { key: 'resend', label: 'Retry', waitMs: 60000 } })
    },
    poll(q) {
      if (q.input && q.input.resend === '1') return ok({ step: 'waiting', state: q.state })
      return expired()
    },
    status: () => ok({ state: 'expired' }),
    refresh: () => ({ ok: false, error: { code: 'auth_required', message: 'Sign in' } }),
    logout: () => ok(null)
  }
})
```

### 逐项调用

回到 `demo` 的上级目录。`check` 会提示缺少说明和更新记录，这两个文件可选。

```bash
fp check demo
fp dev demo
```

把下面的调用粘贴到调试提示符中。`test` 会显示版本和服务器内容语言。`music.resolveMv` 返回 720p 的地址。最后一条 `account.refresh` 故意返回 `auth_required`，演示登录失效。输入 `quit` 退出。

```text
test
migrate {"from":1,"to":2}
danmaku.match {"title":"Rain","episode":1}
danmaku.search {"keyword":"Rain"}
danmaku.episodes {"workId":"w"}
danmaku.fetch {"episodeId":"e1"}
metadata.search {"media":"movie","title":"Rain","secondary":false}
metadata.get {"media":"movie","id":"f","secondary":false}
metadata.probe
metadata.lookup {"kind":"tmdb","id":"1"}
metadata.status
backup.target.put {"name":"fyms-1.age","size":16}
backup.target.putDone {"name":"fyms-1.age","uploadId":"fyms-1.age","status":201,"headers":{}}
backup.target.list
backup.target.open {"remoteId":"fyms-1.age"}
backup.target.remove {"remoteId":"fyms-1.age"}
ai.models
ai.chat {"messages":[{"role":"user","content":"Rain"}],"temperature":0,"maxTokens":32}
source.check {"site":{"endpoint":"https://files.example.com"}}
source.categories {"site":{"endpoint":"https://files.example.com"}}
source.list {"site":{"endpoint":"https://files.example.com"},"page":1}
source.detail {"site":{"endpoint":"https://files.example.com"},"id":"f"}
source.resolve {"site":{"endpoint":"https://files.example.com"},"id":"f","episode":"movie","lines":[{"key":"a","name":"A","ref":"f"}]}
music.search {"query":"Rain","type":"mv","limit":5}
music.searchAll {"query":"Rain","limit":5}
music.suggest {"query":"R"}
music.hot
music.get {"ref":{"type":"mv","id":"v"}}
music.getTracks {"items":[{"id":"t"}]}
music.children {"ref":{"type":"artist","id":"a"},"relation":"mvs","limit":5}
music.browse {"node":"tracks","limit":5}
music.image {"url":"https://files.example.com/t.jpg"}
music.resolve {"ref":{"type":"track","id":"t"},"tier":"standard"}
music.resolveMv {"ref":{"type":"mv","id":"v"},"height":1080}
music.lyrics {"ref":{"type":"track","id":"t"}}
music.match {"items":[{"title":"Rain","artists":["Sky"]}]}
music.parseLink {"url":"https://files.example.com/t"}
music.favorite {"items":[{"ref":{"type":"track","id":"t"}}],"on":true}
music.isFavorite {"items":[{"ref":{"type":"track","id":"t"}}]}
music.playlistCreate {"title":"Rain"}
music.playlistAdd {"ref":{"type":"playlist","id":"p"},"items":[{"ref":{"type":"track","id":"t"}}]}
music.playlistRemove {"ref":{"type":"playlist","id":"p"},"items":[{"ref":{"type":"track","id":"t"}}]}
music.playlistDelete {"ref":{"type":"playlist","id":"p"}}
account.methods
account.start {"method":"demo"}
account.poll {"state":"first","input":{"resend":"1"}}
account.poll {"state":"first","input":{}}
account.status
account.logout
account.refresh
```
