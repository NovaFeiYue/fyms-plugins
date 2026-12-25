# 接口参考

类型文件 [index.d.ts](../sdk/index.d.ts) 列出了全部字段，编辑器会读它。这里写各项的含义和限制。

现在的接口版本是 1.3，扩展点都是试验状态，字段还可能改。用到标着「要接口 1.3」的内容时，清单里写 `"host": ">=1.3"`，1.1、1.2 的同理；不用的写 `>=1.0`，旧版 FYMS 也能装。

## 安装包

`.fyp` 是 zip 文件，用 `fp pack` 生成。`fp` 是[十分钟写一个插件](./quickstart.md)里定义的短命令。

| 文件 | 说明 |
| --- | --- |
| `plugin.json` | 清单，必须有 |
| `main.js` | 代码，必须有。UTF-8 编码的普通脚本，不能用 `import` 和 `export` |
| `README.md` | 插件页「说明」里显示，写给用户看。可以用 Markdown 的标题、列表、表格、链接、代码和粗体。HTML 标签当成文字，图片不显示，链接要写完整的 `http` 或 `https` 地址 |
| `CHANGELOG.md` | 更新记录，每个版本一段，标题里写版本号，新的在前 |
| `icon.png` | 图标，见下面「图标」 |

安装包不超过 5 MB。

## 图标

`icon.png` 可以不写，没有时显示默认图标。它会显示在插件列表、详情和「发现」里，最小只有 24 像素。

- PNG，正方形，建议 192×192，几 KB 就够。最大 256 KB，边长不超过 1024。
- 自己带圆角底色，四个角透明，圆角约为边长的 22%。底色铺满，中间的图形只占六成左右。
- 图形简单一点，线条粗一点，缩到 24 像素还认得出；深色和浅色背景上都要看得清。不要放文字。
- 不要直接用别人的商标，除非你有权使用。

模板里带着默认图标，换成自己的。官方插件的 SVG 源文件和生成脚本在[插件仓库的 icons 目录](https://github.com/NovaFeiYue/fyms-plugins/tree/main/icons)，可以拿来改。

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

必须有的是 `schema`、`id`、`name`、`version`、`runtime`、`engines`、`provides`，其他可以不写。写错名字的字段会被忽略，`fp check` 会提醒。

| 字段 | 说明 |
| --- | --- |
| `schema` | 固定写 1 |
| `runtime` | 固定写 `js` |
| `name`、`description`、`author`、`homepage` | 显示给用户看。名称最多 40 个字，说明最多 200 个字 |
| `id` | 小写字母、数字、短横线，用点分成 2 到 4 段，最多 64 个字符。发布后不能改 |
| `version` | 「数字.数字.数字」，例如 `1.10.0` |
| `engines.host` | 需要的接口版本，写成 `>=1.0`。FYMS 不够新时不能装，会提示用户更新 |
| `instances` | `multiple` 时用户可以配多份，例如两个账号。不写是 `single` |
| `provides` | 接哪些扩展点，每个只能写一次。见下面「扩展点」 |
| `permissions` | 见[权限说明](./permissions.md) |
| `limits.memoryMb` | 最多用多少内存，64 到 128，默认 128 |
| `limits.buckets` | 限速桶。`everyMs` 是平均隔多久一次，`burst` 是能连着用几次，`minGapMs` 是两次之间至少隔多久（可以不写，要接口 1.1）。名为 `default` 的桶对没有指定桶的请求生效 |
| `dataVersion` | 存在 `store` 里的数据的版本，格式变了就加 1，并写 `migrate` 方法 |
| `replacedBy` | 可以不写。这个插件并进了另一个时，写那个插件的 `id`。「发现」里不再列出它，装着的照常能用，会提示可以换过去。旧版 FYMS 会忽略它 |

## 设置项

`settings` 里每一项会显示成一个输入框，值在代码里用 `config.<key>` 读。

| 字段 | 说明 |
| --- | --- |
| `key` | 小写字母开头，只用小写字母、数字、下划线，最多 40 个字符。发布后含义不要变，要变就换一个新的 |
| `label`、`help`、`placeholder` | 名称、说明、输入框里的示例 |
| `type` | 见下表 |
| `required` | 必填。没填时插件是「待设置」，不会被调用 |
| `default` | 默认值，`secret` 不能有 |
| `advanced` | 收进「高级设置」 |
| `options` | `select` 的选项：`[{ "value": "a", "label": "选项甲" }]` |
| `min`、`max`、`maxLength` | 数字的范围、文字的长度。不写 `maxLength` 时最多 4000 字 |
| `showWhen` | 只在另一项等于某个值时显示：`{ "key": "source", "equals": "server" }` |

| 类型 | 得到的值 |
| --- | --- |
| `text` | 文字 |
| `secret` | 文字，加密保存，不会显示原文 |
| `url` | `http` 或 `https` 地址，这个地址自动允许访问 |
| `lines` | 文字的数组，每行一个 |
| `select` | 选中的 `value` |
| `bool` | 真假，不填是假 |
| `number` | 数字 |
| `duration` | 秒数 |
| `size` | 字节数 |
| `json` | 任意 JSON |

没填又没有默认值的项，`config` 里没有这个键。

## 方法怎么写

```js
definePlugin({
  danmaku: { search(q, ctx) { /* …… */ } },
  test(q, ctx) { /* …… */ },
})
```

第一个参数是这次调用的内容，第二个是 `ctx`：

| 字段 | 说明 |
| --- | --- |
| `purpose` | `interactive` 用户在等，`background` 后台任务，`probe` 测试连接，`inspect` 只读自己记的状态，这时不能联网 |
| `deadlineMs` | 最迟什么时候返回，Unix 毫秒。到时间没有返回就中止 |
| `attempt` | 第几次尝试 |
| `instanceId`、`callId` | 哪一份配置、哪一次调用 |

返回值是下面两种之一，可以用 `async` 函数：

```js
return { ok: true, data: 内容 }
return { ok: false, error: { code: 'not_found', message: '给用户看的说明' } }
```

也可以抛出带 `code` 的错误，效果和返回失败一样：

```js
throw Object.assign(new Error('访问令牌不对'), { code: 'auth_required' })
```

成功时还可以带：

| 字段 | 说明 |
| --- | --- |
| `cache` | `{ store, maxAgeSec }`，内容能存多久。`store` 是 `none`、`memory` 或 `disk`。弹幕的 `fetch` 和音乐源会用到。弹幕只有 `disk` 会保存，最长 30 天；不写时存 7 天，新片存 6 小时 |
| `degraded` | 为真表示只用后备方式得到，稍后值得再试 |
| `warnings` | 提醒的文字，数组 |

## 错误代码

| 代码 | 什么时候用 |
| --- | --- |
| `not_found` | 对方明确说没有。**会被记住一段时间，出错时绝不能用** |
| `rate_limited` | 请求太频繁。写上 `retryAfterMs`，这份配置会停到那时候；不写停 1 分钟。自己限速的额度用完、没有真的去问时加上 `notAsked: true`，就不会停（要接口 1.1） |
| `auth_required` | 没有密钥，或密钥不对 |
| `auth_expired` | 登录过期 |
| `forbidden` | 对方拒绝，或没有权限 |
| `region_blocked` | 所在地区不能用 |
| `unavailable` | 暂时不行：网站打不开、返回 5xx、内容看不懂 |
| `invalid_config` | 设置填错了 |
| `unsupported` | 不支持这种请求 |
| `internal` | 插件自己的错误。没有 `code` 的错误都算这个 |

`message` 直接显示给用户，写清楚怎么回事、该怎么办，不要写英文术语，也不要带密钥。

连续 5 次 `unavailable` 或 `internal` 会让这份配置暂停，从 1 分钟起，最长 30 分钟。用户改了设置或测试成功后恢复。

## 顶层的方法

- `test(q, ctx)`：用户点「测试连接」时调用，20 秒内返回。成功时 `data` 是 `{ message: '连接正常' }`。请实际请求一次，密钥不对要能测出来。这份配置登录过账号时，`credential` 也会带上，登录失效要能测出来。
- `migrate(q, ctx)`：`dataVersion` 变大后，升级时用新版本的代码给每份配置各调一次，`q` 是 `{ from, to }`。用 `store` 读旧数据、写新数据。失败时不升级，旧数据不变。

## 扩展点

### 弹幕 `danmaku` 第 1 版

`options` 写 `{}`。播放时，匹配加上取弹幕总共最多 40 秒。5 秒内没取完，播放器先放片子，取完再显示，所以越快越好。用户手动搜索时，每次调用最多 10 秒。

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `match` | `{ title, originalTitle?, year?, season?, episode?, durationMs?, fileName?, externalIds? }` | `{ items: 分集[] }` |
| `search` | `{ keyword, cursor? }` | `{ items: 作品[], next? }` |
| `episodes` | `{ workId, cursor? }` | `{ items: 分集[], next? }` |
| `fetch` | `{ episodeId }` | `{ comments: 弹幕[] }` |

- 作品：`{ id, title, type?, year?, episodeCount? }`。
- 分集：`{ id, workId, workTitle, title, season?, number? }`。`number` 是正片的集号，番外和特别篇不写。
- 弹幕：`{ timeMs, mode?, color, text }`。`mode` 是 `scroll`、`top` 或 `bottom`，不写是滚动。`color` 是整数，白色是 16777215。
- `match` 只返回确定的那一集，拿不准就返回空列表，让用户手动选。电影没有 `season` 和 `episode`。`externalIds` 例如 `{ tmdb: '843' }`。
- `id` 会被存起来以后再用，不要用会变的编号。
- 有下一页时返回 `next`，它会原样出现在下一次的 `cursor` 里。

### 刮削源 `metadata` 第 1 版

```json
{
  "type": "metadata", "api": 1,
  "options": { "stableKey": "my_source", "label": "我的源", "kinds": ["movie", "series", "anime"], "media": ["movie", "series"] }
}
```

| 选项 | 说明 |
| --- | --- |
| `stableKey` | 源的编号，小写字母开头，2 到 32 个字符。会写进影片的资料里，发布后不能改 |
| `label` | 源的名称，最多 20 个字，必须有 |
| `media` | 能回答哪种条目：`movie` 电影，`series` 剧集。必须有。调用时的 `media` 只会是这里写了的 |
| `kinds` | 默认用在哪类片子上：`movie` 所有电影，包括动画电影；`anime` 动画剧集，看媒体库、目录和文件名里有没有「动画」「动漫」「番剧」等字样；`series` 其他剧集。除非只提供图片，否则必须有 |
| `searchIgnoresYear` | 搜索结果和年份无关的条目，例如 `["series"]`。写了以后，FYMS 不会只因为年份不同再问一次。`year` 照样会传 |
| `tmdbBridge` | 认出来之后，用哪个片名去 TMDB 再对一次，对上了以 TMDB 为主：`none`、`title`、`originalTitle`。不写是 `none`。`externalIds` 里已经能给出 `tmdb` 的不用写，FYMS 会直接用那个编号去 TMDB 补资料 |
| `aliasCheck` | 搜完还认不准时，给哪些候选取别名再核对一次。写成 `{ "maxYearDiff": 1, "withoutYear": true, "limit": 1 }`：年份最多差几年（0 到 3）、目录没写年份时要不要核对、最多核对几条（1 到 5）。每条会多调用一次 `get`，用里面的 `aliases`。不写就不核对 |
| `lookupKinds` | 能用哪些别的网站的编号换成自己的，例如 `["tmdb", "imdb"]`，最多 10 种。写了就要有 `lookup` 方法 |
| `imagesOnly` | 只提供图片，不参与识别。写 `true` 时不要写 `kinds`，`get` 可以不返回 `title` |
| `status` | 写 `true` 表示有 `status` 方法 |

有人在等时每次调用最多 20 秒，后台刮削时最多 40 秒，包括限速排队的时间。

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `search` | `{ media, title?, originalTitle?, year?, secondary }` | `{ items: 候选[] }` |
| `get` | `{ media, id, secondary }` | 影片资料 |
| `probe`（可以不写） | `{}` | `{ hit }` |
| `lookup`（可以不写） | `{ kind, id }` | `{ id }` |
| `status`（可以不写） | `{}` | `{ methods: [{ name, coolUntil?, lastError? }] }` |

- 候选至少要有 `providerId` 和 `title`，没有 `providerId` 的会被丢掉。有 `originalTitle`、`aliases`、`year`、`externalIds` 会认得更准。是不是同一部由 FYMS 判断，插件把可能的几部都返回。
- 影片资料至少要有 `title`。`premiered` 写成 `2024-05-01`，`rating` 是 0 到 10。全部字段见类型文件。
- `countries` 是出品国家和地区，中文名、英文名、两位代码都认，例如 `["中国香港", "US"]`，由 FYMS 统一。旧版 FYMS 会忽略它，照样能装。
- 编号和年份的类型要对：`providerId` 是文字，`year` 是整数。类型不对时整次返回都读不了，会当成出错。
- `externalIds` 会用到的键有 `tmdb`、`imdb`、`tvdb`，还有别的刮削源的 `stableKey`。值都是文字。`tmdb` 只写数字，电影还是剧集按这次的 `media` 理解。
- `secondary` 为真时只是给别的源补资料。一次搜索本来就要两三个请求的照常发，只为了补全字段的就省掉。
- 不用自己缓存搜索结果：FYMS 会记 7 天，没有结果的记 1 天。
- `probe` 用一部一定有的片子查一次，返回查到了没有。连续很多次没有结果时，FYMS 用它判断是真没有，还是被网站拦了。
- `lookup` 把 `kind` 这种编号换成自己的编号，换不到时 `id` 返回空。返回的编号会原样传给 `get`。
- `status` 给有几种请求方式、会分别暂停的源用。只能读 `store`，写和删会抛 `forbidden`，也不能联网。`coolUntil` 是 Unix 毫秒，写到什么时候为止，不要写还剩多久：结果会存 30 秒。

### 备份存放的地方 `backup.target` 第 1 版

`options` 写 `{}`。方法写在带引号的 `'backup.target'` 下面。文件内容事先已经加密，由 FYMS 直接收发，不经过插件。

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `put` | `{ name, size }` | `{ request, uploadId }` |
| `putDone` | `{ uploadId, name, status, headers }` | `{ remoteId }` |
| `list` | `{ cursor? }` | `{ items: [{ remoteId, name, size, modifiedAt }], next? }` |
| `open` | `{ remoteId }` | `{ request }` |
| `remove` | `{ remoteId }` | `null` |

- `request` 是 `{ method?, url, headers? }`。不写 `method` 时，上传是 PUT，下载是 GET。地址同样要在允许访问的网站里，上传不跟随跳转。
- `putDone` 的 `status` 是对方返回的状态码，0 表示没有传完。这时清理传了一半的文件，再返回错误。
- 不能留下看起来完整的半份文件：先传成临时名字，`putDone` 里核对大小，再改成正式的名字。
- `list` 只返回名字以 `fyms-` 开头、`.age` 结尾的文件。`modifiedAt` 是 Unix 毫秒，不知道写 0。

用 `fp dev` 试跑 `put` 和 `open` 时，只显示插件给出的地址，不会真的收发文件。

### 大模型 `ai` 第 1 版

`options` 写 `{}`，清单的 `engines.host` 写 `>=1.3`。插件只负责把请求发给模型，把结果和用量拿回来；提示词、每天的上限、检查结果都由 FYMS 做。

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `chat` | `{ messages: [{ role, content }], schema?, maxTokens, temperature }` | `{ text, model, usage: { input, output, cost? }, finish }` |
| `models` | `{}` | `{ items: [{ id }] }`，给用户填设置时参考 |

- `finish` 是 `stop`（说完了）、`length`（太长被截断）或 `refused`（模型或服务商拒绝回答）。**拒绝要用 `refused` 返回，不要抛错**：抛错会当成故障，暂停这份配置。
- 有 `schema` 时，`text` 要是符合它的 JSON。模型不支持时，把要求写进提示词。
- `usage` 按服务商给的填，没有就写 0，FYMS 会自己估计。`cost` 是这次花了多少钱，用户填过单价才算得出来，币种由用户定。
- 有人在等时期限是 20 秒，后台任务是 120 秒。`http.fetch` 默认 30 秒就超时，要按 `ctx.deadlineMs` 设 `timeoutMs`。
- 密钥不对返回 `auth_required`，余额不足返回 `forbidden`，模型名字不对返回 `invalid_config`：这几种会显示在工作台上，后台任务停下来等用户处理。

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

插件提供的是一种引擎，不是一个站点。用户在「在线媒体」里添加站点，类型选这个引擎。

| 选项 | 说明 |
| --- | --- |
| `engine` | 引擎编号，存在站点里，发布后不能改。小写字母、数字和短横线，最多 32 个字符。装了两个编号相同的插件时，只有先装的那个生效 |
| `label` | 名称，最多 20 个字 |
| `fields` | 站点表单里的项，格式与「设置项」相近，类型只有 `text`、`lines`、`bool`、`select`、`json`。`endpoints` 必须有。`endpoints`、`referer`、`user_agent`、`publish_pages`、`auto_discover_mirrors` 是站点原有的项，其余的是插件自己的，放在 `site.config` 里 |
| `capabilities` | 站点支持什么，见下表。不写就是都没有 |

| 能力 | 含义 |
| --- | --- |
| `live_resolve` | 播放时调用 `resolve` 取地址，结果会存很短一会儿。没有写时，`ref` 就是播放地址，不会调用 `resolve` |
| `category_search` | 能在一个分类里搜索。没有写时，`keyword` 和 `category` 不会一起给 |
| `time_filter` | `list` 认 `updatedWithinHours`，只返回最近更新的 |
| `list_lacks_detail` | 列表里没有简介，要在后台逐部读详情 |
| `detail_decides_kind` | 列表分不清电影和剧集，以详情为准 |
| `stable_line_keys` | 线路的 `key` 一直不变，可以按它统计哪条线路好用 |
| `client_direct` | 播放地址不需要特别的请求头，播放器可以直接访问 |
| `publish_pages` | 可以填发布页，自动发现新地址。地址能不能用由 `check` 判断 |
| `incremental_page_cap` | 平时的增量同步只读前几页 |
| `web_line_detection` | 有的线路返回的是网页，不是视频，要先识别出来 |
| `patient_catalog` | 站点普遍很慢，打开片目时多等一会儿 |
| `skip_people_default` | 默认不导入演员，用户可以在站点设置里打开 |
| `retry_playback` | 取不到播放地址时，重新读一次再试 |

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `check` | `{ site }` | `{ ok }`，这个地址是不是能用的站点。检查新发现的镜像时用 |
| `categories`（可以不写） | `{ site }` | `{ items: [{ id, name, aggregate?, kind? }] }`。站点配置里写了分类就不会问 |
| `list` | `{ site, category?, keyword?, page, updatedWithinHours? }` | `{ items, page?, pageCount?, total?, end? }`，`end` 为真表示这是最后一页 |
| `detail` | `{ site, id }` | `{ state, item, playables }`，`state` 见下 |
| `resolve` | `{ site, id, episode, lines }` | `{ variants: [{ key, name, url, codec?, headers? }] }`，空数组表示没有可用线路 |

- `site` 是 `{ id, endpoint, referer, userAgent, categories, config }`。`endpoint` 结尾没有斜杠；`config` 是表单里插件自己的那些项。
- 片目的字段：`externalId`、`name`、`kind`（`movie` 或 `series`）必填，其余可以不给：`year`、`categoryId`、`categoryName`、`poster: { url }`、`summary`、`region`、`remarks`、`upstreamUpdatedAt`、`episodeCount`、`seasonCount`、`actors`、`directors`、`tags`、`code`、`studio`、`releaseDate`、`rating`、`runtimeSeconds`。
- `playables` 是 `[{ key, name, lines: [{ key, name, codec?, ref? }] }]`。电影的 `key` 写 `movie`，剧集写 `e1` 或 `s2e3`。`ref` 由插件自己解释，取播放地址时原样交回；没有声明 `live_resolve` 时，它就是播放地址。
- 每次调用只管 `site.endpoint` 这一个地址，换镜像由 FYMS 做。这个地址自动允许访问，不用写进清单，它可以跳转到别的公网域名。
- `store` 按站点分开，一个站点出问题也只暂停这个站点。
- `list` 的 `items` 为空表示这个分类到底了，出错时一定要抛错，不能返回空数组。

**站点说「没有」和站点出了问题，一定要分清**，弄错了片目会被标成已下架：

| 情况 | 返回 | FYMS 怎么处理 |
| --- | --- | --- |
| 站点明确说没有这部片 | `state: 'missing'` | 隔一天以上、至少 3 次才标为已下架 |
| 页面是 404 或 410 | 错误 `not_found` | 详情同上；目录翻到第 2 页以后算到底 |
| 站点没给内容，或有资料没分集 | `state: 'empty'`，有资料时带上 `item` | 保留已有的资料 |
| 连不上、返回 5xx、内容看不懂、要验证 | 错误 `unavailable` | 换下一个镜像，不暂停站点 |

用 `fp dev` 试跑时，参数里要有站点地址，例如 `source.list {"site":{"endpoint":"https://example.com"},"page":1}`，其余的项会自动填好。

### 音乐源 `music` 第 1 版

要接口 1.2。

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

曲库按需请求，FYMS 不会把它全部取回来，也不会替你翻页到底。

| 选项 | 说明 |
| --- | --- |
| `stableKey` | 源的编号，写法与刮削源相同，发布后不能改。歌曲在 FYMS 里的编号由「`stableKey` + 类型 + `ref.id`」算出，所以重装插件、换账号、多配一份，收藏和歌单都还认得 |
| `label` | 名称，最多 20 个字 |
| `perInstance` | 写 `true` 时，每份配置各算一个源，名称用配置的名字，给「一份配置是一台服务器」的插件用。不写时，几份配置是同一个源的几个账号，内容相同，一份用不了就换下一份。发布后不能改。要接口 1.3 |
| `fillOnly` | 写 `true` 时，只用来给别处的歌补歌词和封面，给歌词网站这类没有歌可放的来源用。它不出现在搜索、浏览、来源列表里，也不播放。见下面「只用来补资料」。要接口 1.3 |
| `types` | 会返回哪些内容。只做歌单链接导入时写空数组，只要有 `parseLink` |
| `search` | 能搜哪些。`lyric` 是按歌词找歌，返回的也是歌曲 |
| `browse` | 有哪些浏览入口，见下表 |
| `auth` | 每个方法要不要账号：`none`（不写就是它）、`optional`、`required`。写操作总是要账号，不用写 |
| `write` | 支持哪些写操作：`favorite.track`、`favorite.album`、`favorite.artist`、`favorite.playlist`、`playlist.create`、`playlist.delete`、`playlist.add`、`playlist.remove` |
| `lyrics` | 能给哪些歌词，没有就不写 |
| `links` | 能认哪些网站的链接，写法与网站许可相同 |
| `maxCache` | 最多缓存多久，用户只能调短。不写 `audioDays` 时音频不会存到磁盘 |

`auth` 写 `none` 的方法，FYMS 调用时不带账号，结果可以给所有人共用。不登录也能用的尽量写 `none`。

**账号私密的歌单不能给别人看**：`get`、`children`、`parseLink` 写 `optional` 时，看不了账号个人内容的人打开歌单，FYMS 不带账号来问，`credential` 是 `null`。这时上游说私密、没有或要登录都行，抛 `forbidden`、`not_found` 或 `auth_required`，FYMS 不会把歌单标成已下架。写 `required` 的总是带着账号，插件要自己保证不返回私密的歌单，所以能写 `optional` 就不要写 `required`。

封面和音频由 FYMS 按清单里的网站许可去取，它们的域名也要写进 `permissions.http`。

封面的地址会存进数据库，不能带登录信息。取图要登录的，`cover.url` 里只放不带登录信息、以后也不变的地址，再写 `image` 方法：FYMS 下载之前用它换成真正能取的地址，只用这一次，不会存。要接口 1.3。

| `node` | 内容 |
| --- | --- |
| `home`、`charts` | 推荐、全部榜单，返回 `sections` |
| `playlists`、`artists`、`albums`、`tracks` | 歌单广场、歌手、新碟、新歌，分类放在 `filters` 里 |
| `radios` | 电台 |
| `my.liked`、`my.playlists`、`my.albums`、`my.artists`、`my.daily`、`my.recent`、`my.radio` | 账号自己的内容，`auth` 必须写 `required`。默认只有管理员看得到 |

| 方法 | 什么时候要写 | 时限 |
| --- | --- | --- |
| `search`、`get`、`children`、`resolve` | `types` 不为空，没有写 `fillOnly` | 8、10、10、8 秒 |
| `browse`、`lyrics`、`parseLink` | 声明了对应的选项 | 10、10、8 秒 |
| `searchAll`、`suggest`、`hot`、`getTracks`、`match`、`image` | 可以不写 | 5、5、5、15、8、5 秒 |
| `favorite`、`isFavorite`、`playlistCreate`、`playlistDelete`、`playlistAdd`、`playlistRemove` | 声明了对应的 `write` | 10 秒 |

**只用来补资料**：清单写 `"fillOnly": true`、`"types": ["track"]`，再写 `lyrics`，这时必须有 `match` 和 `lyrics` 两个方法，不用写 `get`、`children`、`resolve`。

- FYMS 先用 `match` 按歌名、歌手、时长找歌，从里面挑出同一首，再用它的 `ref` 调 `lyrics`。所以 `match` 的结果要有 `artists` 和 `durationMs`，时长差 3 秒以内才算同一首。
- 本地歌曲缺歌词时，按管理员排的次序问各个源。在线歌曲只在自己的源没有歌词时，才来问只用来补资料的源。
- 能补专辑封面、歌手图的，在 `search` 里写 `album`、`artist`，这时还要有 `search` 方法。
- 不能写 `browse`、`links`、`write`、`perInstance`。

参数和返回的全部字段见类型文件里 `Music` 开头的部分。要注意的：

- **`ref.id` 只放上游不变的编号**，最长 128 个字节。隔几年只凭它也要能查详情、取歌词、取播放地址。省请求用的别的编号放进 `hint`，FYMS 会存着，以后原样交回；它可能没有，也可能是旧的。
- **搜不到、没有歌词时返回空的列表**，不要抛 `not_found`。`not_found` 只表示上游明确说没有这一项了，歌会被标成已下架。
- **歌手有译名、别名的，写进 `aliases`**，例如歌手是「周杰倫」、别名是 `["Jay Chou"]`。FYMS 认同一首歌时不分繁简，但不会自己猜译名：你给了，别的来源里写着 Jay Chou 的才对得上。歌曲、专辑的 `artists` 里每一位各写各的；`parseLink` 的 `list` 里写在每首歌上。要接口 1.3，旧版会忽略。
- **没有权限听不算出错**：能取的档位照给，一个都没有就返回空的 `variants` 加 `denied`，`reason` 是 `vip`、`purchase`、`account`、`region`、`removed` 或 `other`。`message` 给管理员看（后台「试一试」和「最近的问题」），写清楚怎么办；观众只看到「这首歌暂时放不了」。
- `resolve` 的 `tier` 是用户想要的最高档，返回不超过它的几档，从好到差。有地址不等于能下载，FYMS 会逐个试，都不行时带上 `exclude` 再问一次，插件不用先查。
- **写操作一次最多 50 项，要在时限内返回**。来不及发的，在 `failed` 里写 `{ id, message, later: true }`，FYMS 会接着再调一次，只带这些；一项都没有写成时不再调。上游说太频繁时，另外写 `retryAfterMs`（和 `done` 同级），FYMS 就停下，这次剩下的都不再发。`later` 只能用在确实没有发出去的项上：FYMS 不重试可能已经写成的。旧版 FYMS 会忽略这两个字段，把它们当成没有写成。
- 只给试听时写上 `preview`。所有来源都没有完整版时才会用，页面会标明。
- `variants[].key` 要稳定：同一首歌同一个 `key` 必须是同一份内容，缓存靠它认。`variants[].cache` 写 `{ "store": "disk", "maxAgeSec": … }` 音频才会落盘。
- 逐字歌词用 `lines`，每个字的 `startMs` 从歌曲开头算起。普通歌词直接给 `lrc`。
- 某一种请求被限制时，把冷却时间记进 `store`，抛 `rate_limited` 并写 `notAsked: true`，这样只影响这一次。不写 `notAsked` 会暂停整份配置，所有人都听不了。
- 写操作只由管理员点击触发，FYMS 不会自动重试，插件里也不要重试。

### 账号 `account` 第 1 版

要接口 1.2。给要登录的插件用，可以和别的扩展点一起声明：

```json
{ "type": "account", "api": 1, "options": { "label": "我的账号", "scopes": ["site"], "required": false } }
```

一份配置登录一个账号，由管理员在插件页操作；要几个账号就建几份配置。`label` 是页面上的名称，`scopes` 现在写 `["site"]`，`required` 为真表示不登录就用不了。

| 方法 | 参数 | 返回的 `data` |
| --- | --- | --- |
| `methods` | `{}` | `{ items: [{ id, label, kind, help? }] }`，`kind` 是 `qrcode`、`password`、`sms`、`cookie` 或 `token` |
| `start` | `{ method }` | 登录的一步，见下 |
| `poll` | `{ state, input? }` | 登录的一步。反复调用，直到 `done` 或 `failed` |
| `refresh` | `{}` | `done` 和新的凭据 |
| `status` | `{}` | `{ state, profile? }`，`state` 是 `ok`、`limited` 或 `expired` |
| `logout`（可以不写） | `{}` | `null` |

登录的一步是 `{ step, state?, message?, qr?, form?, pollAfterMs?, expiresAt?, credential?, profile? }`：

| `step` | 含义 |
| --- | --- |
| `form` | 要用户填写，写上 `form: [{ key, label, type, placeholder? }]`，`type` 是 `text` 或 `secret`。填好的内容在下一次 `poll` 的 `input` 里 |
| `qrcode` | 显示二维码，写上 `qr.image`（`data:` 开头的 PNG、JPEG 或 GIF）或 `qr.text`。`qr.link` 是在手机上可以直接打开的地址 |
| `waiting` | 等用户在手机上确认 |
| `done` | 成功，必须有 `credential` |
| `failed` | 没有成功，在 `message` 里写原因 |

- `state` 由下一次 `poll` 原样交回，只留在服务端，不会发给浏览器。不要放在 `store` 里，两个人可能同时登录。
- **`credential` 是任意 JSON 对象，最多 16 KB**，FYMS 加密保存，调用时从全局的 `credential` 读。它是只读的，只有 `poll` 和 `refresh` 返回的才会保存。里面写上 `expiresAt`（Unix 毫秒），FYMS 会在剩下三分之一有效期时调用 `refresh`；想自己定时间就写 `refreshAfter`。
- 别的方法抛 `auth_expired` 时，FYMS 先续期，再重试一次原来的调用，`ctx.attempt` 是 2。插件不要自己在别的方法里续期。
- **`refresh` 只在对方明确说失效时抛 `auth_required`**，账号会标成要重新登录。网络不通抛 `unavailable`，FYMS 过一小时再试。
- `ctx.account` 是 `{ id, scope }`。重新登录后 `id` 会变，存在 `store` 里、跟账号有关的内容要跟着换。
- 日志和错误文字里的凭据会自动打码，但仍然不要主动写出来。

## 能用的函数

### `http.fetch(url, options?)`

```js
const response = http.fetch('https://api.example.com/items', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ page: 1 }),
  bucket: 'api',
  timeoutMs: 10000,
})
```

直接返回 `{ status, url, headers, headers_all, cookies, body }`，不用 `await`。

- 4xx 和 5xx 不抛错，要自己看 `status`。连不上、超时、没有许可会抛错。
- 正文最多发 1 MB、收 8 MB。一次调用最多 200 个请求。单个请求默认 30 秒。
- 不能设置 `Host`、`Content-Length`、`Transfer-Encoding`、`Connection`，设了会抛错。`Accept-Encoding` 会被忽略，内容总是解压好的。
- 默认的 `User-Agent` 是一个普通的浏览器。网站要求写明自己是谁时，在 `headers` 里设 `User-Agent`。
- 返回的 `headers` 的名字是标准写法，例如 `response.headers['Content-Type']`。
- 取图片等二进制内容时写 `encoding: 'base64'`，得到 base64 文字；写 `encoding: 'bytes'` 得到 `Uint8Array`。`body` 也可以直接给 `Uint8Array`。后两样要接口 1.2。
- 默认跟随跳转。跳到别的网站（域名或端口不同，或从 https 到 http）时，只带 `Accept`、`User-Agent`、`Range`、`Content-Type`、你自己写的 `Referer` 这类说明内容的请求头，`Authorization`、`Cookie`、`X-API-Key` 等都不带。写 `redirect: 'manual'` 时原样返回 3xx，自己读 `Location` 和 `Set-Cookie`，要接口 1.2。
- `bucket` 指定用哪个限速桶，默认排队等。写 `wait: false` 时轮不到就抛 `rate_limited`。

抛出的错误有 `code`、`message`，多数还有 `reason`：

| `reason` | 含义 |
| --- | --- |
| `host_not_allowed` | 清单里没有这个网站 |
| `lan_blocked` | 是内网地址，用户没有允许访问内网 |
| `rate_limited` | 限速桶满了，请求没有发出去。`retryAfterMs` 是要等多久，`notAsked` 为真，所以让它抛出去也不会停掉这份配置 |
| `dns_failed`、`connect_failed`、`timeout` | 找不到域名、连不上、超时 |
| `too_large` | 内容太大 |
| `too_many` | 这次调用的请求太多了 |
| `invalid_request` | 地址不对、桶名没有声明、设置了不允许的请求头 |

多数时候不用处理，让它抛出去就行：说明已经写好了，用户看得懂。

### `store`

```js
store.set('works', list, 3600) // 存 1 小时，不写第三个参数就不过期
const list = store.get('works') // 没有或过期时是 null
store.delete('works')
```

每份配置各有一份。值是能转成 JSON 的内容，单个最多 1 MB；键最多 256 个字节。空间满了会抛错。

### `html`

```js
const page = html.parse(response.body)
for (const item of page.find('.list > li')) {
  const link = item.first('a')           // 没有时是 null
  log(link.text(), link.attr('href'))    // 没有这个属性时是 null
}
```

选择器是 CSS 写法。节点还有 `html()`，返回这个节点的 HTML。只取一个值时可以用 `html.text(文本, 选择器)`、`html.attr(文本, 选择器, 属性)`、`html.select(文本, 选择器)`，但每次都会重新解析，处理列表时用 `parse`。

没有 XML 解析。简单的 XML 可以直接用 `html.parse`，但自己闭合的标签（`<a/>`）要先写成 `<a></a>`。

### 其他

| 函数 | 说明 |
| --- | --- |
| `log(...)` | 写进插件日志。一次调用最多 200 行，每行最多 4 KB |
| `url.queryEscape(text)` | 编码查询参数里的值 |
| `url.resolve(base, href)` | 把相对地址补全 |
| `url.path(url)`、`url.expand(模板, 值)` | 取路径；替换 `{name}` 占位符 |
| `crypto.md5`、`sha1`、`sha256`、`hmacSha256(key, text)` | 返回小写十六进制 |
| `crypto.hmac(算法, key, text, 格式)` | 算法是 `sha1`、`sha256` 或 `sha512`，格式是 `hex` 或 `base64`。要接口 1.1 |
| `crypto.aesDecrypt(data, key, iv, mode)`、`aesEncrypt` | `mode` 是 `cbc` 或 `ecb`，密文是 base64 |
| `crypto.digest(算法, data)` | 返回 `Uint8Array`，`data` 是 `Uint8Array` 或文字。算法是 `md5`、`sha1`、`sha256`、`sha512`。要接口 1.2 |
| `crypto.encrypt(算法, key, iv, data, 补齐?)`、`decrypt` | 全部用 `Uint8Array`。算法是 `aes-cbc` 或 `aes-ecb`（`iv` 写 `null`），补齐是 `pkcs7`（默认）或 `none`。要接口 1.2 |
| `base64.encode`、`base64.decode`、`btoa`、`atob` | 按 UTF-8 处理，二进制内容会坏，用下面的 `bytes` |
| `bytes.fromText`、`toText`、`fromHex`、`toHex`、`fromBase64`、`toBase64` | 文字、十六进制、base64 与 `Uint8Array` 互换。`fromText`、`toText` 的第二个参数是编码：`utf-8`、`gbk`、`latin1`。要接口 1.2 |
| `bytes.random(长度)` | 安全的随机数，最多 1024 个字节。要接口 1.2 |
| `compress.inflate(data, 格式)` | 解压，格式是 `zlib`、`gzip` 或 `raw`，解压后最多 8 MB，结尾多出来的内容会忽略。要接口 1.2 |
| `rule.eval(内容, 表达式)` | 用 FYMS 在线规则的表达式取值 |
| `decoders.vplayer(脚本, 网页地址)` | 从网页脚本里取出 vplayer 播放器的视频地址 |

`JSON`、`Date`、`RegExp`、`Map`、`Promise` 等 JavaScript 自带的都能用。没有 `fetch`、`URL`、`setTimeout`、`require`、`process`。

## 运行时的限制

- 每次调用都从头执行 `main.js`，变量不会留到下一次，要留的放进 `store`。
- `JSON.parse` 最多 1 万层，再深抛 `SyntaxError`。
- 内存最多 128 MB。返回的内容最多 8 MB，大的结果分页返回。
- 1 小时里崩溃 3 次（包括内存超限）会被自动停用。
