# 接口参考

本页说明插件接口各字段的含义和限制。完整的字段定义在类型文件 [index.d.ts](../sdk/index.d.ts) 中，编辑器会读取它并提供代码补全。

当前宿主接口为 1.8。清单的 `engines.host` 指定插件能运行的最低版本，例如 `"host": ">=1.8"`。扩展点的 `api` 仍填 `1`。如果插件在旧版会跳过新功能，可以声明较低的宿主版本。扩展点仍在试验中，字段可能调整。

## 接口版本

| 版本 | 新增内容 |
| --- | --- |
| 1.0 | 弹幕、刮削源、备份存储，顶层方法和基础宿主函数 |
| 1.1 | 在线源、`crypto.hmac`、`notAsked` 和限速桶的 `minGapMs` |
| 1.2 | 音乐源、账号和全局变量 `credential`，二进制请求与响应、手动重定向、字节处理、压缩和加解密函数 |
| 1.3 | AI、音乐源的 `image`、`perInstance`、`fillOnly` 和歌手别名 |
| 1.4 | 音乐视频（MV）的搜索、详情、歌手列表和播放地址，新增 `mv` 和 `resolveMv` |
| 1.5 | 登录时使用 WebSocket，新增 `ws` 权限和函数。二维码过期时返回 `expired` |
| 1.6 | 带账号的普通调用成功后，可以在结果顶层返回新的 `credential` |
| 1.7 | `ctx.host`、登录表单的 `submit` 和 `action`，支持不含输入框的表单 |
| 1.8 | 多语言清单和说明文件、`i18n.<语言>.messages`、`fyms.t` 及 `ctx.language` |

[离线示例](./quickstart.md#离线示例)包含七个扩展点的完整清单、实现和逐项调用参数。下表中的权限适用于各扩展点的所有方法。

| 方法 | 权限与限制 |
| --- | --- |
| `test`, `migrate`, `fyms.t`, `store`, `html` | 本地操作无须额外权限。`store` 使用当前配置的配额 |
| `danmaku`, `metadata`, `ai`, `backup.target` | 声明相应的 `provides`。请求和文件传输地址须获准访问。`metadata.status` 只能读存储，不能联网 |
| `source` | 本次调用允许访问 `site.endpoint`，存储按站点隔离 |
| `music` | `auth` 按方法设置，MV 用 `mv.auth`，写入需声明 `write` 并登录。音频、视频和封面域名也要授权 |
| `account` | 由管理员登录。只有 `start` 和 `poll` 能使用获准的 WebSocket |

所有方法中的 `http.fetch` 都遵守[网站和内网权限](./permissions.md)。本地计算、编解码和日志函数不需要额外权限。

## 安装包

`.fyp` 文件是 zip 格式的压缩包，使用 `fp pack` 生成。`fp` 是[编写第一个插件](./quickstart.md#准备开发环境)中定义的命令别名。

| 文件 | 说明 |
| --- | --- |
| `plugin.json` | 必需。插件清单 |
| `main.js` | 必需。插件代码，UTF-8 编码的普通脚本，不能使用 `import` 和 `export` |
| `README.md` | 使用说明，显示在插件详情页的「使用说明」中。支持 Markdown 的标题、列表、表格、链接、代码和粗体。HTML 标签按文本显示，图片不显示，链接需要使用完整的 `http` 或 `https` 地址 |
| `CHANGELOG.md` | 更新记录。每个版本一节，标题为版本号，新版本在前 |
| `icon.png` | 插件图标，参见「图标」一节 |

安装包最大 5 MiB，解压后最多 20 MiB，最多 64 个文件。

## 图标

`icon.png` 是可选的，没有时显示默认图标。图标显示在插件列表、详情页和「发现」中，最小尺寸为 24 像素。

- 使用正方形 PNG，建议尺寸为 192×192，文件大小几 KB。上限为 256 KB，边长不超过 1024。
- 图标自带圆角底色，四角透明，圆角半径约为边长的 22%。底色铺满画面，图形约占六成。
- 图形应当简洁，线条稍粗，缩小到 24 像素时仍可辨认，并且在深色和浅色背景上都清晰。不要包含文字。
- 除非已获得授权，不要使用他人的商标。

模板中包含默认图标，发布前请替换。官方插件图标的 SVG 源文件和生成脚本在[插件仓库的 icons 目录](../icons)中，可以在此基础上修改。

## 清单

```json
{
  "schema": 1,
  "id": "zhangsan.danmaku",
  "name": "我的弹幕",
  "version": "1.0.0",
  "description": "一句话说明",
  "author": "张三",
  "homepage": "https://example.com",
  "runtime": "js",
  "engines": { "host": ">=1.0" },
  "instances": "multiple",
  "provides": [{ "type": "danmaku", "api": 1, "options": {} }],
  "permissions": { "http": [{ "hosts": ["api.example.com"], "reason": "取弹幕" }], "store": { "maxMb": 20 } },
  "limits": { "memoryMb": 128, "buckets": { "default": { "everyMs": 500, "burst": 4 } } },
  "settings": [],
  "dataVersion": 1
}
```

`schema`、`id`、`name`、`version`、`runtime`、`engines` 和 `provides` 是必需字段，其他字段可选。无法识别的字段会被忽略，`fp check` 会给出提醒。

| 字段 | 说明 |
| --- | --- |
| `schema` | 固定为 1 |
| `runtime` | 固定为 `js` |
| `name`、`description`、`author`、`homepage` | 显示给用户的信息。名称最多 40 个字，说明最多 200 个字 |
| `id` | 使用小写字母、数字和连字符，用点分为 2 到 4 段，最多 64 个字符。发布后不能修改 |
| `version` | 格式为「数字.数字.数字」，例如 `1.10.0` |
| `engines.host` | 所需的接口版本，格式为 `>=1.0`。FYMS 版本过低时无法安装，并提示用户更新 |
| `instances` | 设为 `multiple` 时，用户可以创建多份配置，例如两个账号。默认为 `single` |
| `provides` | 使用的扩展点，每个扩展点只能声明一次，参见「扩展点」一节 |
| `permissions` | 参见[权限说明](./permissions.md) |
| `limits.memoryMb` | 内存上限，64 到 128，默认 128 |
| `limits.buckets` | 限速桶。`everyMs` 为平均请求间隔，`burst` 为允许连续请求的次数，`minGapMs` 为两次请求的最小间隔（可选，需要接口 1.1）。没有指定限速桶的请求使用名为 `default` 的桶 |
| `dataVersion` | `store` 中数据的版本。数据格式变化时加 1，并实现 `migrate` 方法 |
| `replacedBy` | 可选。插件已合并到另一个插件时，填写新插件的 `id`。「发现」中不再显示旧插件，已安装的可以继续使用，并提示用户更换。旧版 FYMS 会忽略这个字段 |
| `i18n` | 1.8 起按语言提供界面文字和消息，见[多种语言](#多种语言) |

## 设置项

`settings` 中的每一项显示为一个输入框，在代码中通过 `config.<key>` 读取。

| 字段 | 说明 |
| --- | --- |
| `key` | 以小写字母开头，只能使用小写字母、数字和下划线，最多 40 个字符。发布后含义不能改变，需要改变时使用新的名称 |
| `label`、`help`、`placeholder` | 名称、说明和输入框中的示例 |
| `type` | 设置项的类型，见下表 |
| `required` | 是否必填。必填项没有填写时，插件显示为「待设置」，不会被调用 |
| `default` | 默认值。`secret` 类型不能设置默认值 |
| `advanced` | 是否归入「高级设置」 |
| `options` | `select` 类型的选项：`[{ "value": "a", "label": "选项甲" }]` |
| `min`、`max`、`maxLength` | 数字的范围和文本的最大长度。没有设置 `maxLength` 时，文本最多 4000 字 |
| `showWhen` | 仅在另一项等于指定值时显示：`{ "key": "source", "equals": "server" }` |

| 类型 | 返回的值 |
| --- | --- |
| `text` | 文本 |
| `secret` | 文本。加密保存，页面上不显示原文 |
| `url` | `http` 或 `https` 地址，自动允许访问该地址 |
| `lines` | 文本数组，每行一项 |
| `select` | 选中项的 `value` |
| `bool` | 布尔值，没有填写时为假 |
| `number` | 数字 |
| `duration` | 秒数 |
| `size` | 字节数 |
| `json` | 任意 JSON |

没有填写并且没有默认值的设置项，不会出现在 `config` 中。

## 多种语言

接口 1.8 的 `fyms.t(code, text, values?)` 返回字符串。`code` 是固定的消息编号，`text` 是缺少译文时显示的原文。`values` 是占位符到字符串、数字或字符串数组的映射。函数不需要权限。

```js
const message = fyms.t('ready', 'API {version}, content language {lang}',
  { version: ctx.host, lang: ctx.language || 'zh-CN' })
```

把译文写在 `plugin.json` 的 `i18n` 下，语言为 `zh-CN`、`zh-TW` 或 `en`。例如下面的片段和离线示例的 `test` 配合使用。

```json
{
  "i18n": {
    "zh-CN": { "messages": { "ready": "接口 {version}，内容语言 {lang}" } },
    "zh-TW": { "messages": { "ready": "API {version}，內容語言 {lang}" } }
  }
}
```

| 每种语言下的字段 | 对应的文字 |
| --- | --- |
| `name`, `description` | 名称和说明，译文分别最多 60 和 300 个字符 |
| `settings.<key>`, `fields.<key>` | 设置项和在线站点字段的 `label`、`help`、`placeholder` 和 `options.<value>` |
| `permissions.http`, `permissions.anyHost` | 按原顺序列出各组的理由，任意网站的理由单独写 |
| `provides.<type>`, `browse.<node>` | 扩展点和音乐浏览入口的 `label` |
| `messages.<code>` | 最多 500 个字符的纯文本。缺少编号或参数时显示原文 |

- 编号以小写字母开头，只用小写字母、数字、下划线和点。用字面量，便于 `fp check` 检查。原文用 `{count}`，译文还支持 `{count:number}` 和 `{count|song|songs}`。
- 界面按用户语言显示提示、按钮和错误。`ctx.language` 是服务器选择的内容语言，用于向上游请求片名等资料。保留用户和上游提供的名字。
- `fp dev` 显示的 `message_i18n` 由 FYMS 生成。可把返回的字符串交给 `new Error` 或 `store`，不要比较、截断或用作键。用完整的句子，把其他消息作为参数传入。登录 `state`、日志和网络请求只保留原文。
- 旧版忽略 `i18n`。要兼容旧版，先判断 `typeof fyms === 'undefined'`，没有时自行替换原文中的占位符。`i18n` 同一层的键不要只用大小写区分。
- `README.en.md`、`README.zh-TW.md`、`CHANGELOG.en.md` 和 `CHANGELOG.zh-TW.md` 与原文一起打包。更新记录用版本号作标题，`fp check` 会提示缺少的译文。

## 方法的参数和返回值

```js
definePlugin({
  danmaku: { search(q, ctx) { return { ok: true, data: { items: [] } } } },
  test(q, ctx) { return { ok: true, data: { message: ctx.host || 'OK' } } },
})
```

第一个参数是本次调用的内容，第二个参数 `ctx` 包含以下字段：

| 字段 | 说明 |
| --- | --- |
| `purpose` | 调用的目的。`interactive` 表示用户正在等待，`background` 表示后台任务，`probe` 表示测试连接，`inspect` 表示只读取插件自己记录的状态，此时不能访问网络 |
| `deadlineMs` | 返回的截止时间，Unix 毫秒。超时后调用会被中止 |
| `attempt` | 第几次尝试 |
| `instanceId`、`callId` | 配置和本次调用的标识 |
| `host` | 1.7 起提供的宿主接口版本字符串，如 `1.8` |
| `language` | 1.8 起提供的服务器内容语言 |
| `account` | 带账号调用时为 `{ id, scope }`，从 1.2 起提供 |

方法返回以下两种结果之一，也可以使用 `async` 函数：

```js
return { ok: true, data: { items: [] } }
return { ok: false, error: { code: 'not_found', message: '给用户看的说明' } }
```

抛出带有 `code` 的错误，与返回失败结果的效果相同：

```js
throw Object.assign(new Error('访问令牌不对'), { code: 'auth_required' })
```

成功时可以附加以下字段：

| 字段 | 说明 |
| --- | --- |
| `cache` | `{ store, maxAgeSec }`，内容可以缓存的位置和时间。`store` 为 `none`、`memory` 或 `disk`。弹幕的 `fetch` 和音乐源会使用这个字段。弹幕只有设为 `disk` 时才会保存，最长 30 天；没有设置时保存 7 天，新片保存 6 小时 |
| `degraded` | 为真时，表示结果来自备用方式，稍后可以重试 |
| `warnings` | 提醒信息的数组 |
| `credential` | 1.6 起返回完整的新凭据，见账号一节 |

## 错误代码

| 代码 | 使用场景 |
| --- | --- |
| `not_found` | 对方明确表示内容不存在。**这个结果会缓存一段时间，请求失败时不能使用** |
| `rate_limited` | 请求过于频繁。通过 `retryAfterMs` 指定等待时间，这份配置会暂停到该时间，没有指定时暂停 1 分钟。如果是插件自己的限速额度用完、请求没有发出，添加 `notAsked: true`，配置不会暂停（需要接口 1.1） |
| `auth_required` | 没有密钥，或密钥不正确 |
| `auth_expired` | 登录已过期 |
| `forbidden` | 对方拒绝访问，或没有权限 |
| `region_blocked` | 当前地区无法使用 |
| `unavailable` | 暂时不可用，包括网站无法访问、返回 5xx、内容无法解析 |
| `invalid_config` | 设置不正确 |
| `unsupported` | 不支持这种请求 |
| `internal` | 插件自身的错误。没有 `code` 的错误按此处理 |

`message` 会直接显示给用户，请说明问题的原因和处理方法，不要使用英文术语，也不要包含密钥。

一份配置连续 5 次返回 `unavailable` 或 `internal` 后会暂停，从 1 分钟开始，最长 30 分钟。用户修改设置或测试连接成功后恢复。

## 顶层方法

- `test(q, ctx)`：用户点击「测试连接」时调用，需要在 20 秒内返回。成功时 `data` 为 `{ message: '连接正常' }`。这个方法应当发送一次真实的请求，能够检测出密钥错误。如果这份配置登录过账号，会同时提供 `credential`，应当能够检测出登录失效。
- `migrate(q, ctx)`：`dataVersion` 增加后，升级时使用新版本的代码为每份配置调用一次，`q` 为 `{ from, to }`。在方法中使用 `store` 读取旧数据并写入新数据。失败时不会升级，旧数据保持不变。 成功时返回 `{ ok: true, data: null }`。

## 扩展点

### 弹幕 `danmaku` 第 1 版

`options` 设为 `{}`。播放时，匹配和获取弹幕的总时间不超过 40 秒。如果 5 秒内没有完成，播放器会先开始播放，获取完成后再显示弹幕，因此应当尽快返回。用户手动搜索时，每次调用不超过 10 秒。

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `match` | `{ title, originalTitle?, year?, season?, episode?, durationMs?, fileName?, externalIds? }` | `{ items: 分集[] }` |
| `search` | `{ keyword, cursor? }` | `{ items: 作品[], next? }` |
| `episodes` | `{ workId, cursor? }` | `{ items: 分集[], next? }` |
| `fetch` | `{ episodeId }` | `{ comments: 弹幕[] }` |

- 作品：`{ id, title, type?, year?, episodeCount? }`。
- 分集：`{ id, workId, workTitle, title, season?, number? }`。`number` 为正片的集号，番外和特别篇省略这个字段。
- 弹幕：`{ timeMs, mode?, color, text }`。`mode` 为 `scroll`、`top` 或 `bottom`，默认滚动。`color` 为整数，白色是 16777215。
- `match` 只返回能够确定的分集，无法确定时返回空列表，由用户手动选择。电影没有 `season` 和 `episode`。`externalIds` 的格式为 `{ tmdb: '843' }`。
- `id` 会被保存并在以后使用，必须是不会变化的标识。
- 有下一页时返回 `next`，它会原样作为下一次调用的 `cursor`。

### 刮削源 `metadata` 第 1 版

```json
{
  "type": "metadata", "api": 1,
  "options": { "stableKey": "my_source", "label": "我的源", "kinds": ["movie", "series", "anime"], "media": ["movie", "series"] }
}
```

| 选项 | 说明 |
| --- | --- |
| `stableKey` | 数据源的标识，以小写字母开头，2 到 32 个字符。它会写入影片的元数据，发布后不能修改 |
| `label` | 必需。数据源的名称，最多 20 个字 |
| `media` | 必需。支持的条目类型：`movie` 为电影，`series` 为剧集。调用时的 `media` 只会是这里声明的值 |
| `kinds` | 默认用于哪些影片：`movie` 为所有电影，包括动画电影；`anime` 为动画剧集，根据媒体库、文件夹和文件名中是否包含「动画」「动漫」「番剧」等字样判断；`series` 为其他剧集。只提供图片的数据源可以省略，其他情况必需 |
| `searchIgnoresYear` | 搜索结果与年份无关的条目类型，例如 `["series"]`。声明后，FYMS 不会仅因年份不同而再次搜索。`year` 仍然会传入 |
| `tmdbBridge` | 识别成功后，使用哪个片名到 TMDB 再次匹配，匹配成功时以 TMDB 的结果为主：`none`、`title`、`originalTitle`，默认为 `none`。如果 `externalIds` 已经包含 `tmdb`，不需要设置，FYMS 会直接使用该编号到 TMDB 补充元数据 |
| `aliasCheck` | 搜索后无法确定结果时，获取候选的别名再次核对。格式为 `{ "maxYearDiff": 1, "withoutYear": true, "limit": 1 }`，依次为年份的最大差值（0 到 3）、文件夹名中没有年份时是否核对、最多核对的数量（1 到 5）。每个候选会多调用一次 `get`，使用返回的 `aliases`。省略时不核对 |
| `lookupKinds` | 可以根据哪些网站的编号查询到自己的编号，例如 `["tmdb", "imdb"]`，最多 10 种。声明后必须实现 `lookup` 方法 |
| `imagesOnly` | 只提供图片，不参与识别。设为 `true` 时不要声明 `kinds`，`get` 可以不返回 `title` |
| `status` | 设为 `true` 表示实现了 `status` 方法 |

用户正在等待时，每次调用不超过 20 秒；后台刮削时不超过 40 秒。时间包括限速排队。

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `search` | `{ media, title?, originalTitle?, year?, secondary }` | `{ items: 候选[] }` |
| `get` | `{ media, id, secondary }` | 影片元数据 |
| `probe`（可选） | `{}` | `{ hit }` |
| `lookup`（可选） | `{ kind, id }` | `{ id }` |
| `status`（可选） | `{}` | `{ methods: [{ name, coolUntil?, lastError? }] }` |

- 候选必须包含 `providerId` 和 `title`，缺少 `providerId` 的候选会被丢弃。提供 `originalTitle`、`aliases`、`year` 和 `externalIds` 可以提高识别的准确率。是否为同一部影片由 FYMS 判断，插件应当返回所有可能的结果。
- 影片元数据必须包含 `title`。`premiered` 的格式为 `2024-05-01`，`rating` 的范围为 0 到 10。全部字段见类型文件。
- `countries` 为出品国家和地区，支持中文名、英文名和两位代码，例如 `["中国香港", "US"]`，由 FYMS 统一格式。旧版 FYMS 会忽略这个字段，不影响安装。
- 编号和年份的类型必须正确：`providerId` 为文本，`year` 为整数。类型错误时整个返回值无法读取，按调用失败处理。
- `externalIds` 支持的键有 `tmdb`、`imdb`、`tvdb`，以及其他刮削源的 `stableKey`，值都是文本。`tmdb` 只填写数字，电影或剧集由本次调用的 `media` 决定。
- `secondary` 为真时，表示只为其他数据源补充元数据。完成搜索所必需的请求照常发送，仅用于补全字段的请求可以省略。
- 插件不需要缓存搜索结果。FYMS 会缓存 7 天，没有结果时缓存 1 天。
- `probe` 查询一部确定存在的影片，返回是否查询到。连续多次没有结果时，FYMS 用它判断是确实没有结果，还是被网站限制访问。
- `lookup` 把 `kind` 类型的编号转换为自己的编号，无法转换时 `id` 返回空值。返回的编号会原样传给 `get`。
- `status` 用于包含多种请求方式、并且会分别暂停的数据源。方法中只能读取 `store`，写入和删除会抛出 `forbidden`，也不能访问网络。`coolUntil` 为暂停结束的时间，Unix 毫秒，不要填写剩余时长，因为结果会缓存 30 秒。

### 备份存储 `backup.target` 第 1 版

`options` 设为 `{}`。方法定义在带引号的 `'backup.target'` 下。文件内容在传输前已经加密，由 FYMS 直接收发，不经过插件。

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `put` | `{ name, size }` | `{ request, uploadId }` |
| `putDone` | `{ uploadId, name, status, headers }` | `{ remoteId }` |
| `list` | `{ cursor? }` | `{ items: [{ remoteId, name, size, modifiedAt }], next? }` |
| `open` | `{ remoteId }` | `{ request }` |
| `remove` | `{ remoteId }` | `null` |

- `request` 的格式为 `{ method?, url, headers? }`。省略 `method` 时，上传使用 PUT，下载使用 GET。地址必须在允许访问的网站范围内，上传时不跟随重定向。
- `putDone` 中的 `status` 为对方返回的状态码，0 表示上传没有完成。此时应当清理未完成的文件，然后返回错误。
- 不能留下看似完整的部分文件。上传时使用临时文件名，在 `putDone` 中核对大小，再改为正式的文件名。
- `list` 只返回名称以 `fyms-` 开头、以 `.age` 结尾的文件。`modifiedAt` 为 Unix 毫秒，未知时填写 0。

使用 `fp dev` 调试 `put` 和 `open` 时，只显示插件返回的地址，不会传输文件。

### 大语言模型 `ai` 第 1 版

`options` 设为 `{}`，清单的 `engines.host` 设为 `>=1.3`。插件负责把请求发送给模型，并返回结果和用量。提示词、每日上限和结果检查由 FYMS 处理。

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `chat` | `{ messages: [{ role, content }], schema?, maxTokens, temperature }` | `{ text, model, usage: { input, output, cost? }, finish }` |
| `models` | `{}` | `{ items: [{ id }] }`，供用户填写设置时参考 |

- `finish` 为 `stop`（正常结束）、`length`（超出长度被截断）或 `refused`（模型或服务商拒绝回答）。**拒绝回答时必须返回 `refused`，不能抛出错误**，否则会被视为故障，导致这份配置暂停。
- 提供了 `schema` 时，`text` 必须是符合它的 JSON。模型不支持时，在提示词中说明格式要求。
- `usage` 使用服务商返回的数值，没有时填写 0，由 FYMS 估算。`cost` 为本次调用的费用，只有用户填写了单价时才能计算，币种由用户决定。
- 用户正在等待时，时限为 20 秒，后台任务为 120 秒。`http.fetch` 默认 30 秒超时，需要根据 `ctx.deadlineMs` 设置 `timeoutMs`。
- 密钥错误时返回 `auth_required`，余额不足时返回 `forbidden`，模型名称错误时返回 `invalid_config`。这些错误会显示在工作台上，后台任务会暂停，等待用户处理。

### 在线源 `source` 第 1 版

```json
{
  "type": "source", "api": 1,
  "options": {
    "engine": "my-engine", "label": "我的接口", "capabilities": ["live_resolve"],
    "fields": [{ "key": "endpoints", "label": "站点地址（每行一个）", "type": "lines" }]
  }
}
```

插件提供的是一种引擎，而具体的站点由用户在「在线媒体」中添加，类型选择这个引擎。

| 选项 | 说明 |
| --- | --- |
| `engine` | 引擎的标识，保存在站点中，发布后不能修改。使用小写字母、数字和连字符，最多 32 个字符。安装了两个标识相同的插件时，只有先安装的插件有效 |
| `label` | 名称，最多 20 个字 |
| `fields` | 站点表单中的字段，格式与「设置项」相近，类型只支持 `text`、`lines`、`bool`、`select`、`json`。`endpoints` 是必需的。`endpoints`、`referer`、`user_agent`、`publish_pages`、`auto_discover_mirrors` 是站点的内置字段，其他字段属于插件，保存在 `site.config` 中 |
| `capabilities` | 站点支持的能力，见下表。省略时表示都不支持 |

| 能力 | 含义 |
| --- | --- |
| `live_resolve` | 播放时调用 `resolve` 获取地址，结果只缓存很短的时间。没有声明时，`ref` 就是播放地址，不会调用 `resolve` |
| `category_search` | 支持在分类中搜索。没有声明时，不会同时传入 `keyword` 和 `category` |
| `time_filter` | `list` 支持 `updatedWithinHours`，只返回最近更新的影片 |
| `list_lacks_detail` | 列表中没有简介，需要在后台逐部读取详情 |
| `detail_decides_kind` | 列表无法区分电影和剧集，以详情为准 |
| `stable_line_keys` | 线路的 `key` 固定不变，可以用它统计各条线路的可用性 |
| `client_direct` | 播放地址不需要特殊的请求头，播放器可以直接访问 |
| `publish_pages` | 支持填写发布页，自动发现新地址。地址是否可用由 `check` 判断 |
| `incremental_page_cap` | 增量同步时只读取前几页 |
| `web_line_detection` | 部分线路返回网页，而非视频，需要先识别 |
| `patient_catalog` | 站点普遍较慢，打开影片时延长等待时间 |
| `skip_people_default` | 默认不导入演员，用户可以在站点设置中打开 |
| `retry_playback` | 无法获取播放地址时，重新读取一次再重试 |

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `check` | `{ site }` | `{ ok }`，表示该地址是否为可用的站点，在检查新发现的镜像时使用 |
| `categories`（可选） | `{ site }` | `{ items: [{ id, name, aggregate?, kind? }] }`。站点配置中已经填写分类时不会调用 |
| `list` | `{ site, category?, keyword?, page, updatedWithinHours? }` | `{ items, page?, pageCount?, total?, end? }`，`end` 为真表示最后一页 |
| `detail` | `{ site, id }` | `{ state, item, playables }`，`state` 的含义见下文 |
| `resolve` | `{ site, id, episode, lines }` | `{ variants: [{ key, name, url, codec?, headers? }] }`，空数组表示没有可用线路 |

- `site` 的格式为 `{ id, endpoint, referer, userAgent, categories, config }`。`endpoint` 末尾没有斜杠；`config` 为表单中属于插件的字段。
- 影片条目的必填字段为 `externalId`、`name`、`kind`（`movie` 或 `series`）。可选字段有 `year`、`categoryId`、`categoryName`、`poster: { url }`、`summary`、`region`、`remarks`、`upstreamUpdatedAt`、`episodeCount`、`seasonCount`、`actors`、`directors`、`tags`、`code`、`studio`、`releaseDate`、`rating`、`runtimeSeconds`。
- `playables` 的格式为 `[{ key, name, lines: [{ key, name, codec?, ref? }] }]`。电影的 `key` 为 `movie`，剧集为 `e1` 或 `s2e3`。`ref` 的内容由插件定义，获取播放地址时原样传回；没有声明 `live_resolve` 时，它就是播放地址。
- 每次调用只处理 `site.endpoint` 这一个地址，由 FYMS 负责切换镜像。该地址自动允许访问，不需要在清单中声明，并且可以重定向到其他公网域名。
- `store` 按站点隔离。一个站点出现问题时，只暂停该站点。
- `list` 返回的 `items` 为空，表示该分类没有更多内容。请求失败时必须抛出错误，不能返回空数组。

**必须区分「站点中没有该影片」和「站点出现故障」**，否则影片会被错误地标记为已下架：

| 情况 | 返回 | FYMS 的处理 |
| --- | --- | --- |
| 站点明确表示影片不存在 | `state: 'missing'` | 间隔一天以上、累计至少 3 次后标记为已下架 |
| 页面返回 404 或 410 | 错误 `not_found` | 详情的处理同上；列表从第 2 页开始视为没有更多内容 |
| 站点没有返回内容，或有元数据但没有分集 | `state: 'empty'`，有元数据时一并返回 `item` | 保留已有的元数据 |
| 无法连接、返回 5xx、内容无法解析、要求验证 | 错误 `unavailable` | 切换到下一个镜像，不暂停站点 |

使用 `fp dev` 调试时，参数中必须包含站点地址，例如 `source.list {"site":{"endpoint":"https://example.com"},"page":1}`，其他字段会自动填写。

### 音乐源 `music` 第 1 版

需要接口 1.2。

```json
{
  "type": "music", "api": 1,
  "options": {
    "stableKey": "my_music", "label": "我的音乐",
    "types": ["track", "album", "artist", "playlist", "chart", "radio"],
    "search": ["track", "album", "artist", "playlist", "lyric"],
    "browse": [
      { "node": "charts", "label": "排行榜" },
      { "node": "my.liked", "label": "我喜欢", "auth": "required" }
    ],
    "auth": { "resolve": "optional" },
    "write": ["favorite.track"],
    "lyrics": { "timing": ["line", "word"], "roles": ["original", "translation", "romanization"] },
    "links": ["music.example.com"],
    "maxCache": { "audioDays": 30, "imageDays": 90, "lyricsDays": 90, "catalogHours": 24 }
  }
}
```

FYMS 按需请求曲库的内容，不会获取整个曲库，也不会自动翻到最后一页。

| 选项 | 说明 |
| --- | --- |
| `stableKey` | 音乐源的标识，格式与刮削源相同，发布后不能修改。歌曲在 FYMS 中的编号由「`stableKey` + 类型 + `ref.id`」计算，因此重新安装插件、更换账号或增加配置后，收藏和歌单仍然有效 |
| `label` | 名称，最多 20 个字 |
| `perInstance` | 设为 `true` 时，每份配置是一个单独的音乐源，名称使用配置的名称，适用于每份配置对应一台服务器的插件。省略时，多份配置是同一个音乐源的多个账号，内容相同，一份不可用时使用下一份。发布后不能修改。需要接口 1.3 |
| `fillOnly` | 设为 `true` 时，只用于为其他来源的歌曲补充歌词和封面，适用于歌词网站等不提供播放的来源。它不会出现在搜索、浏览和来源列表中，也不参与播放，参见下文「仅补充歌词和封面」。需要接口 1.3 |
| `types` | 返回的内容类型。只提供歌单链接导入时设为空数组，并实现 `parseLink` |
| `search` | 支持搜索的类型。`lyric` 表示按歌词搜索，返回的也是歌曲 |
| `browse` | 浏览入口，见下表 |
| `auth` | 各方法是否需要账号：`none`（默认）、`optional`、`required`。写操作始终需要账号，不需要声明 |
| `write` | 支持的写操作：`favorite.track`、`favorite.album`、`favorite.artist`、`favorite.playlist`、`playlist.create`、`playlist.delete`、`playlist.add`、`playlist.remove` |
| `lyrics` | 支持的歌词类型，不提供歌词时省略 |
| `mv` | 1.4 起支持 MV，必须实现 `resolveMv` |
| `links` | 支持解析的网站链接，格式与网站权限相同 |
| `maxCache` | `audioDays` 省略或为 0 时音频不落盘，指定后管理员可选择一直保留。其他上限只能缩短 |

`auth` 为 `none` 的方法，FYMS 调用时不提供账号，结果可以由所有用户共用。不登录也可以使用的方法，应当尽量设为 `none`。

**账号的私密歌单不能提供给其他用户。** `get`、`children`、`parseLink` 设为 `optional` 时，如果打开歌单的用户无权查看账号的个人内容，FYMS 调用时不提供账号，`credential` 为 `null`。此时上游返回私密、不存在或要求登录，都可以抛出 `forbidden`、`not_found` 或 `auth_required`，FYMS 不会把歌单标记为已下架。设为 `required` 时始终提供账号，插件必须自行保证不返回私密歌单，因此能够使用 `optional` 时不要使用 `required`。

封面和音频由 FYMS 根据清单中的网站权限下载，它们的域名也需要在 `permissions.http` 中声明。

封面地址会保存到数据库，不能包含登录信息。如果下载图片需要登录，在 `cover.url` 中填写不包含登录信息并且固定不变的地址，再实现 `image` 方法。FYMS 在下载之前调用它，换取实际的下载地址，该地址只使用一次，不会保存。需要接口 1.3。

| `node` | 内容 |
| --- | --- |
| `home`、`charts` | 推荐和全部榜单，返回 `sections` |
| `playlists`、`artists`、`albums`、`tracks` | 歌单广场、歌手、新碟、新歌，分类通过 `filters` 提供 |
| `radios` | 电台 |
| `my.liked`、`my.playlists`、`my.albums`、`my.artists`、`my.daily`、`my.recent`、`my.radio` | 个人内容必须设为 `auth: "required"`。默认对所有人隐藏，管理员可选仅自己或所有人可见 |

| 方法 | 何时需要实现 | 时限 |
| --- | --- | --- |
| `search`、`get`、`children`、`resolve` | `types` 不为空，并且没有设置 `fillOnly` | 8、10、10、8 秒 |
| `browse`、`lyrics`、`parseLink` | 声明了对应的选项 | 10、10、8 秒 |
| `resolveMv` | 声明 `mv` | 8 秒 |
| `searchAll`、`suggest`、`hot`、`getTracks`、`match`、`image` | 可选 | 5、5、5、15、8、5 秒 |
| `favorite`、`isFavorite`、`playlistCreate`、`playlistDelete`、`playlistAdd`、`playlistRemove` | 声明了对应的 `write` | 10 秒 |

**仅补充歌词和封面**：在清单中设置 `"fillOnly": true` 和 `"types": ["track"]`，并声明 `lyrics`。此时必须实现 `match` 和 `lyrics` 两个方法，不需要实现 `get`、`children`、`resolve`。

- FYMS 先调用 `match`，根据歌名、歌手和时长查找歌曲，从结果中选择同一首，再用它的 `ref` 调用 `lyrics`。因此 `match` 的结果必须包含 `artists` 和 `durationMs`，时长相差 3 秒以内才视为同一首。
- 本地歌曲缺少歌词时，按照管理员设置的顺序查询各个来源。在线歌曲只有在自己的来源没有歌词时，才会查询仅补充歌词和封面的来源。
- 能够补充专辑封面和歌手图片时，在 `search` 中声明 `album`、`artist`，并实现 `search` 方法。
- 不能声明 `mv`, `browse`、`links`、`write`、`perInstance`。

`ref` = `{ type, id }`，`target` = `{ ref, hint? }`，`entity` 至少包含 `ref` 和 `title`。下表列出 `q` 和成功时的 `data`，问号表示可选。除 `image`（1.3）和 `resolveMv`（1.4）外，以下方法从 1.2 起提供。

| 方法 | 参数 | 返回值 |
| --- | --- | --- |
| `search` | `{ query, type, limit, cursor? }` | `{ items: entity[], next?, total?, filters?, sorts? }` |
| `searchAll` | `{ query, limit }` | `{ best?, tracks?, albums?, artists?, playlists? }` |
| `suggest` | `{ query }` | `{ items: string[] }` |
| `hot` | `{}` | `{ items: [{ text, note? }] }` |
| `get` | `target` | `entity` |
| `getTracks` | `{ items: [{ id, hint? }] }` | `{ items: entity[], missing?: string[] }` |
| `children` | `{ ref, relation, limit, cursor?, sort?, filters? }` | `{ items: entity[], next?, total?, filters?, sorts? }` |
| `browse` | `{ node, limit, cursor?, filters? }` | `{ items?, sections?, next?, total?, filters? }` |
| `resolve` | `{ ref, hint?, tier, exclude? }` | `{ variants: [{ key, tier, label, url }], available?, denied?, hint? }` |
| `resolveMv` | `{ ref, hint?, height, exclude? }` | `{ variants: [{ key, height, url, label?, codec?, size?, headers?, expiresAt? }], available?, denied? }` |
| `image` | `{ url }` | `{ url, headers? }` |
| `lyrics` | `target` | `{ documents: [{ role, lang?, timing, lrc?, lines?, offsetMs? }], instrumental? }` |
| `match` | `{ items: [{ title, artists, album?, durationMs?, isrc?, aliases? }] }` | `{ results: [{ items: entity[] }] }` |
| `parseLink` | `{ url, cursor? }` | `{ ref }`, `{ list }`, `null` |
| `isFavorite` | `{ items: target[] }` | `{ ids: string[] }` |
| `favorite` | `{ items: target[], on }` | `{ done: string[], failed?, retryAfterMs? }` |
| `playlistCreate` | `{ title, description? }` | `{ ref }` |
| `playlistDelete` | `{ ref }` | `null` |
| `playlistAdd`, `playlistRemove` | `{ ref, items: target[] }` | `{ done: string[], failed?, retryAfterMs? }` |

**MV**（1.4）

1. 在 `options` 中设置 `"mv": { "search": true, "auth": "optional" }`。`types` 必须包含 `track`，不能启用 `fillOnly`。不要在 `types`、`search` 或 `auth` 中再添加 `mv`，旧版会拒绝安装。`mv.auth` 只控制 `resolveMv`，默认 `none`。
2. 歌曲的 `mv` 填视频编号。`get` 用 `{ type: 'mv', id }` 取详情，返回 `title`、`artists`、`cover`、`durationMs`、`releaseDate`、`playCount`，不能播放时标记 `access: 'unavailable'`。歌手的 `children` 使用 `relation: 'mvs'`。只有启用 `mv.search` 才会收到 `type: 'mv'` 的搜索。
3. 默认关闭播放，管理员按来源指定最高分辨率。`resolveMv` 在 8 秒内按分辨率从高到低返回不超过 `height` 的选项，跳过 `exclude` 中的 `key`。仅支持能按 `Range` 读取的 H.264 MP4。`available` 列出所有清晰度，无法播放时返回空 `variants` 和 `denied`。

参数和返回值的全部字段见类型文件中以 `Music` 开头的部分。实现时的要求：

- **`ref.id` 只能使用上游固定不变的编号**，最长 128 个字节。间隔很长时间后，仅凭这个编号也必须能够查询详情、歌词和播放地址。用于减少请求的其他编号放在 `hint` 中，FYMS 会保存并在以后原样传回，但它可能不存在，也可能已经过期。
- **没有搜索结果或歌词时返回空列表**，不要抛出 `not_found`。`not_found` 只表示上游明确说明该内容已不存在，歌曲会被标记为已下架。
- **歌手有译名或别名时填写 `aliases`**，例如歌手为「示例歌手」，别名为 `["Example Artist"]`。FYMS 判断是否为同一首歌时不区分简体和繁体，但不会推测译名。提供别名后，才能与其他来源中使用译名的歌曲匹配。歌曲和专辑的 `artists` 中，每位歌手分别填写；`parseLink` 返回的 `list` 在每首歌曲上填写。需要接口 1.3，旧版会忽略。
- **没有播放权限不属于错误。** 返回能够获取的音质，全部无法获取时返回空的 `variants` 和 `denied`，`reason` 为 `vip`、`purchase`、`account`、`region`、`removed` 或 `other`。`message` 显示给管理员（后台的「试听」和「最近的问题」），请说明处理方法。普通用户只会看到「这首歌暂时放不了」。
- `resolve` 的 `tier` 为用户需要的最高音质，返回不超过该音质的多个选项，从高到低排列。获得地址不代表可以下载，FYMS 会逐个尝试，全部失败时带上 `exclude` 再次调用，插件不需要预先检查。
- **写操作一次最多 50 项，并且必须在时限内返回。** 来不及发送的项目，在 `failed` 中返回 `{ id, message, later: true }`，FYMS 会再次调用，只传入这些项目；如果没有任何项目写入成功，则不再调用。上游提示请求过于频繁时，另外返回 `retryAfterMs`（与 `done` 同级），FYMS 会停止发送本次剩余的项目。`later` 只能用于确定没有发送的项目，因为 FYMS 不会重试可能已经写入的操作。旧版 FYMS 会忽略这两个字段，把这些项目视为写入失败。
- 只提供试听片段时设置 `preview`。所有来源都没有完整版时才会使用，页面会标注为试听。
- `variants[].key` 必须固定。同一首歌曲的同一个 `key` 必须对应相同的内容，缓存根据它识别。`variants[].cache` 设为 `{ "store": "disk", "maxAgeSec": … }` 时，音频才会保存到磁盘。
- 逐字歌词使用 `lines`，每个字的 `startMs` 从歌曲开头计算。普通歌词直接使用 `lrc`。
- 某一种请求被限制时，把恢复时间保存到 `store`，抛出 `rate_limited` 并设置 `notAsked: true`，这样只影响本次调用。没有设置 `notAsked` 时会暂停整份配置，所有用户都无法播放。
- 写操作由管理员发起。只允许继续发送已标记 `later` 的未发送项。

### 账号 `account` 第 1 版

需要接口 1.2。用于需要登录的插件，可以与其他扩展点一起声明：

```json
{ "type": "account", "api": 1, "options": { "label": "我的账号", "scopes": ["site"], "required": false } }
```

每份配置登录一个账号，由管理员在插件页面操作。需要多个账号时，创建多份配置。`label` 为页面上显示的名称，`scopes` 目前固定为 `["site"]`，`required` 为真时表示必须登录才能使用。

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `methods` | `{}` | `{ items: [{ id, label, kind, help? }] }`，`kind` 为 `qrcode`、`password`、`sms`、`cookie` 或 `token` |
| `start` | `{ method }` | 登录步骤，见下文 |
| `poll` | `{ state, input? }` | 登录步骤。重复调用，直到返回 `done` 或 `failed` |
| `refresh` | `{}` | `done` 和新的凭据 |
| `status` | `{}` | `{ state, profile? }`，`state` 为 `ok`、`limited` 或 `expired` |
| `logout`（可选） | `{}` | `null` |

登录步骤的格式为 `{ step, state?, message?, qr?, form?, submit?, action?, pollAfterMs?, expiresAt?, expired?, credential?, profile? }`：

| `step` | 含义 |
| --- | --- |
| `form` | 需要用户填写内容，通过 `form: [{ key, label, type, placeholder? }]` 定义表单，`type` 为 `text` 或 `secret`。用户填写的内容在下一次 `poll` 的 `input` 中 |
| `qrcode` | 显示二维码，提供 `qr.image`（以 `data:` 开头的 PNG、JPEG 或 GIF）或 `qr.text`。`qr.link` 为可以在手机上直接打开的地址 |
| `waiting` | 等待用户在手机上确认 |
| `done` | 登录成功，必须包含 `credential` |
| `failed` | 登录失败，在 `message` 中说明原因 |

- `state` 会在下一次 `poll` 时原样传回，只保存在服务器上，不会发送给浏览器。不要把它保存在 `store` 中，因为可能有两个用户同时登录。
- `state` 是最长 8 KiB 的字符串。一次登录最多 15 分钟，轮询默认每 2 秒一次，`pollAfterMs` 限制在 1000 到 30000 之间。二维码过期时返回 `{ step: 'failed', expired: true, message: 'Expired' }`，1.5 起页面自动换码。
- 1.7 起，`submit` 指定主按钮文字，填写后允许 `form: []`。点击时 `poll` 收到 `input: {}`，自动轮询不带 `input`。旧版没有 `ctx.host`，需提供至少一个输入框。
- `action: { key: 'resend', label: 'Retry', waitMs: 60000 }` 添加次按钮，点击时只提交 `{ resend: '1' }`。等待时间最多 10 分钟。两种按钮原文最多 12 个字符，译文最多 30 个。只有收到 `input` 时才发送验证码，避免自动轮询重复发送。
- 1.6 起，普通调用从上游收到更新的登录信息时，返回 `{ ok: true, data, credential: { ...credential, ...changes } }`。`changes` 只含变动的字段，合并后必须是完整凭据。只有本次带账号且成功时才保存。10 秒内只保存第一次，期间账号已更换或续期则丢弃。不改变账号资料和续期时间。
- **`credential` 可以是任意 JSON 对象，最大 16 KB。** FYMS 加密保存，调用时通过全局变量 `credential` 读取。它是只读的。设置 `expiresAt`（Unix 毫秒）后，FYMS 会在有效期剩余三分之一时调用 `refresh`；需要自行指定时间时，设置 `refreshAfter`。
- 其他方法抛出 `auth_expired` 时，FYMS 先刷新凭据，再重试一次原来的调用，此时 `ctx.attempt` 为 2。插件不要在其他方法中自行刷新凭据。 音乐源的 `resolve` 设为 `optional` 时，续期失败后会尝试不带账号播放。
- **只有对方明确表示凭据失效时，`refresh` 才能抛出 `auth_required`**，账号会被标记为需要重新登录。网络故障时抛出 `unavailable`，FYMS 会在一小时后重试。
- `ctx.account` 的格式为 `{ id, scope }`。重新登录后 `id` 会改变，`store` 中与账号有关的内容需要相应更新。
- 日志和错误信息中的凭据会自动隐藏，但插件仍然不应主动输出凭据。

## 可用的函数

### `http.fetch(url, options?)`

使用入门模板的 `catalog` 设置，调试本机示例时加 `-lan`。

```js
const response = http.fetch(config.catalog, {
  method: 'GET',
  headers: { Accept: 'application/json' },
  bucket: 'default',
  redirect: 'manual',
  timeoutMs: 10000,
})
```

直接返回 `{ status, url, headers, headers_all, cookies, body }`，不需要 `await`。

- 状态码为 4xx 和 5xx 时不会抛出错误，需要检查 `status`。无法连接、超时和没有权限时会抛出错误。
- 请求正文最大 1 MB，响应正文最大 8 MB。一次调用最多发送 200 个请求，单个请求默认 30 秒超时。
- 不能设置 `Host`、`Content-Length`、`Transfer-Encoding`、`Connection`，否则会抛出错误。`Accept-Encoding` 会被忽略，返回的内容已经解压。
- 默认的 `User-Agent` 与普通浏览器相同。网站要求标明客户端时，在 `headers` 中设置 `User-Agent`。
- 返回的 `headers` 使用标准的大小写，例如 `response.headers['Content-Type']`。
- 获取图片等二进制内容时，设置 `encoding: 'base64'` 得到 base64 文本，设置 `encoding: 'bytes'` 得到 `Uint8Array`。`body` 也可以直接使用 `Uint8Array`。后两种用法需要接口 1.2。
- 默认跟随重定向。重定向到其他网站时（域名或端口不同，或从 https 变为 http），只发送 `Accept`、`User-Agent`、`Range`、`Content-Type` 和手动设置的 `Referer` 等描述内容的请求头，不发送 `Authorization`、`Cookie`、`X-API-Key` 等。设置 `redirect: 'manual'` 时直接返回 3xx 响应，由插件读取 `Location` 和 `Set-Cookie`，需要接口 1.2。 跨站 307 或 308 需要重发正文时，直接返回重定向响应。
- `bucket` 指定使用的限速桶，默认排队等待。设置 `wait: false` 时，如果需要等待，会立即抛出 `rate_limited`。

抛出的错误包含 `code` 和 `message`，多数情况下还包含 `reason`：

| `reason` | 含义 |
| --- | --- |
| `host_not_allowed` | 清单中没有声明该网站 |
| `lan_blocked` | 目标是内网地址，用户没有允许访问内网 |
| `rate_limited` | 限速桶已满，请求没有发送。`retryAfterMs` 为需要等待的时间，`notAsked` 为真，因此直接抛出这个错误不会暂停配置 |
| `dns_failed`、`connect_failed`、`timeout` | 域名解析失败、连接失败、超时 |
| `too_large` | 内容超过大小限制 |
| `too_many` | 本次调用的请求数超过限制 |
| `invalid_request` | 地址不正确、限速桶没有声明，或设置了不允许的请求头 |

多数情况下不需要捕获这些错误，直接抛出即可，错误信息已经包含面向用户的说明。

### WebSocket

1.5 起仅限 `account.start` 和 `account.poll`，须在 `permissions.http` 为完整域名声明 `"ws": true`。用 `state` 传递连接编号。旧版没有 `ws` 时隐藏这种登录方式。

| 调用 | 返回值 |
| --- | --- |
| `ws.open(url, { headers?, protocols?, timeoutMs? }?)` | 连接编号字符串。仅支持 `wss`，默认连接超时 10 秒 |
| `ws.send(id, data)` | 发送字符串或 `Uint8Array`，返回布尔值，已断开时为 `false` |
| `ws.receive(id, waitMs?)` | `{ data, closed, reason }`。取最早的字符串或字节数组，无消息时为 `null`。默认不等，最多等 5000 毫秒 |
| `ws.close(id)` | 关闭连接，无返回值 |

每个插件最多同时连接两条，每条最长 5 分钟，单条消息最大 64 KiB，收发各最多 1 MiB。宿主每 25 秒发送 ping。应用协议需要的心跳由 `poll` 发送，页面切到后台时可能暂停。登录结束、取消、停用或升级时自动断开。`reason` 为 `closed`、`expired`、`too_large` 或 `gone`。下面的片段沿用离线示例的 `ok` 和 `expired`。替换成实际登录地址后，将两个函数注册到 `account`，按服务协议处理成功消息。

```js
function start() {
  const id = ws.open('wss://push.example.com/login')
  if (!ws.send(id, 'subscribe')) return expired()
  return ok({ step: 'waiting', state: id })
}
function poll(q) {
  const reply = ws.receive(q.state, 2000)
  if (reply.closed || reply.data === 'expired') {
    ws.close(q.state)
    return expired()
  }
  return ok({ step: 'waiting', state: q.state })
}
```

### `store`

```js
store.set('works', [{ id: 1 }], 3600) // 存 1 小时，不写第三个参数就不过期
const list = store.get('works') // 没有或过期时是 null
store.delete('works')
```

每份配置有独立的存储空间。值必须能够转换为 JSON，单个值最大 1 MB，键最长 256 个字节。空间不足时会抛出错误。

### `html`

```js
const page = html.parse('<ul class="list"><li><a href="https://example.com/">Rain</a></li></ul>')
for (const item of page.find('.list > li')) {
  const link = item.first('a')           // 没有时是 null
  if (link) log(link.text(), link.attr('href'))    // 没有这个属性时是 null
}
```

使用 CSS 选择器查找节点。节点的 `html()` 方法返回该节点的 HTML。只需要获取一个值时，可以使用 `html.text(文本, 选择器)`、`html.attr(文本, 选择器, 属性)`、`html.select(文本, 选择器)`，但每次调用都会重新解析，处理列表时应当使用 `parse`。

没有提供 XML 解析器。简单的 XML 可以使用 `html.parse`，但需要先把自闭合标签（`<a/>`）替换为 `<a></a>`。

### 其他函数

| 函数 | 说明 |
| --- | --- |
| `fyms.t(code, text, values?)` | 返回带译文的字符串，见[多种语言](#多种语言)。需要接口 1.8 |
| `log(...)` | 写入插件日志。一次调用最多 200 行，每行最多 4 KB |
| `url.queryEscape(text)` | 对查询参数的值进行编码 |
| `url.resolve(base, href)` | 把相对地址转换为完整地址 |
| `url.path(url)`、`url.expand(模板, 值)` | 获取路径；替换 `{name}` 占位符 |
| `crypto.md5`、`sha1`、`sha256`、`hmacSha256(key, text)` | 返回小写十六进制文本 |
| `crypto.hmac(算法, key, text, 格式)` | 算法为 `sha1`、`sha256` 或 `sha512`，格式为 `hex` 或 `base64`。需要接口 1.1 |
| `crypto.aesDecrypt(data, key, iv, mode)`、`aesEncrypt` | `mode` 为 `cbc` 或 `ecb`，密文使用 base64 |
| `crypto.digest(算法, data)` | 返回 `Uint8Array`，`data` 为 `Uint8Array` 或文本。算法为 `md5`、`sha1`、`sha256`、`sha512`。需要接口 1.2 |
| `crypto.encrypt(算法, key, iv, data, 补齐?)`、`decrypt` | 参数和返回值使用 `Uint8Array`。算法为 `aes-cbc` 或 `aes-ecb`（`iv` 设为 `null`），填充方式为 `pkcs7`（默认）或 `none`。需要接口 1.2 |
| `base64.encode`、`base64.decode`、`btoa`、`atob` | 按 UTF-8 处理。处理二进制内容会造成损坏，请使用下面的 `bytes` |
| `bytes.fromText`、`toText`、`fromHex`、`toHex`、`fromBase64`、`toBase64` | 在文本、十六进制、base64 与 `Uint8Array` 之间转换。`fromText`、`toText` 的第二个参数为编码：`utf-8`、`gbk`、`latin1`。需要接口 1.2 |
| `bytes.random(长度)` | 生成安全的随机数，最多 1024 个字节。需要接口 1.2 |
| `compress.inflate(data, 格式)` | 解压数据，格式为 `zlib`、`gzip` 或 `raw`，解压后最大 8 MB，忽略末尾多余的内容。需要接口 1.2 |
| `rule.eval(内容, 表达式)` | 使用 FYMS 在线规则的表达式提取内容 |
| `decoders.vplayer(脚本, 网页地址)` | 从网页脚本中提取 vplayer 播放器的视频地址 |

可以使用 `JSON`、`Date`、`RegExp`、`Map`、`Promise` 等 JavaScript 内置对象。没有 `fetch`、`URL`、`setTimeout`、`require`、`process`。

## 运行时限制

- 每次调用都会从头执行 `main.js`，变量不会保留到下一次调用，需要保留的内容存入 `store`。
- `JSON.parse` 最多支持 1 万层嵌套，超过时抛出 `SyntaxError`。
- Linux 子进程默认内存上限为 128 MiB。Windows 和 macOS 在主进程内运行，没有同等的内存隔离。单次返回上限为 8 MiB。
- 1 小时内崩溃 3 次（包括超出内存上限）会被自动停用。
