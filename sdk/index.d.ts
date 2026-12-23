// FYMS 插件的类型说明，只给编辑器提示用，插件本身写普通的 JS，没有构建步骤。
// 在 main.js 第一行写 /// <reference path="../../sdk/index.d.ts" /> 就有提示。
// 字段与 FYMS 程序逐个核对过。各项的用法见文档「接口参考」。

declare namespace Fyms {
  /** 传给 definePlugin 的对象。清单的 provides 里声明了哪个扩展点，就写哪个。 */
  interface Plugin {
    /** 用户点「测试连接」时调用。返回的 message 显示给用户。 */
    test?(q: {}, ctx: CallContext): Returns<{ message?: string } | null>
    /** 清单的 dataVersion 变大时，用新版本的代码给每份配置各调一次，用来转换 store 里的旧数据。 */
    migrate?(q: { from: number; to: number }, ctx: CallContext): Returns<unknown>
    metadata?: Metadata
    danmaku?: Danmaku
    'backup.target'?: BackupTarget
  }

  // ---- 返回值和错误 ----

  type Returns<T> = Result<T> | Promise<Result<T>>
  type Result<T> = Success<T> | Failure

  interface Success<T> {
    ok: true
    data: T
    /** 内容能存多久。不写时弹幕按 FYMS 默认的时长保存。 */
    cache?: CachePolicy
    /** 只用后备方式得到，稍后值得再试。 */
    degraded?: boolean
    warnings?: string[]
  }

  interface Failure {
    ok: false
    error: ErrorInfo
  }

  interface ErrorInfo {
    code: ErrorCode
    /** 直接显示给用户，写清楚原因和怎么办，不要带密钥。 */
    message: string
    /** 只在 rate_limited 时有用：多少毫秒之后再来。 */
    retryAfterMs?: number
  }

  /** not_found 表示对方明确说没有，会被记住一段时间；出了错绝不能用它，要用 unavailable。 */
  type ErrorCode =
    | 'not_found' | 'rate_limited' | 'auth_required' | 'auth_expired' | 'forbidden'
    | 'region_blocked' | 'unavailable' | 'invalid_config' | 'unsupported' | 'internal'

  interface CachePolicy {
    store: 'none' | 'memory' | 'disk'
    maxAgeSec: number
    scope?: 'instance' | 'account' | 'user'
  }

  interface CallContext {
    callId: string
    /** 这是哪一份配置。 */
    instanceId: string
    /** 最迟什么时候返回，Unix 毫秒。 */
    deadlineMs: number
    /** interactive：用户在等；background：后台任务；probe：测试连接。 */
    purpose: 'interactive' | 'background' | 'probe'
    attempt: number
    account?: { id: string; scope: 'site' | 'user' }
    subject?: string
  }

  /** 宿主函数抛出的错误。不处理时，code 和 message 会成为整次调用的结果。 */
  interface HostError extends Error {
    code: ErrorCode
    /** 细分的原因，例如 host_not_allowed、lan_blocked、timeout。 */
    reason?: string
    retryAfterMs?: number
  }

  // ---- 刮削源 metadata ----

  interface Metadata {
    search(q: MetadataSearch, ctx: CallContext): Returns<{ items: MetadataCandidate[] }>
    get(q: MetadataGet, ctx: CallContext): Returns<MetadataDetails>
    /** 连续很多次没有结果时，用一部一定有的片子确认源是不是正常。 */
    probe?(q: {}, ctx: CallContext): Returns<{ hit: boolean }>
  }

  interface MetadataSearch {
    media: 'movie' | 'series'
    title?: string
    originalTitle?: string
    year?: number
    /** 只是给别的源补资料，不要为它多发请求。 */
    secondary: boolean
  }

  interface MetadataGet {
    media: 'movie' | 'series'
    id: string
    secondary: boolean
  }

  interface MetadataCandidate {
    providerId: string
    title: string
    originalTitle?: string
    aliases?: string[]
    year?: number
    popularity?: number
    posterUrl?: string
    /** 别的网站的编号，例如 { tmdb: '843', imdb: 'tt0118694' }。 */
    externalIds?: Record<string, string>
    adultContent?: boolean
    adultReasons?: string[]
    certifications?: string[]
  }

  interface MetadataDetails {
    title: string
    originalTitle?: string
    aliases?: string[]
    overview?: string
    tagline?: string
    year?: number
    /** 首映日期，YYYY-MM-DD。 */
    premiered?: string
    /** 0 到 10。 */
    rating?: number
    genres?: string[]
    studios?: string[]
    platforms?: string[]
    actors?: MetadataActor[]
    directors?: string[]
    posterUrls?: string[]
    backdropUrls?: string[]
    /** 季号 → 海报地址。 */
    seasonPosters?: Record<number, string>
    externalIds?: Record<string, string>
    adultContent?: boolean
    adultReasons?: string[]
    certifications?: string[]
  }

  interface MetadataActor {
    name: string
    role?: string
    order?: number
    tmdbId?: number
    imageUrl?: string
  }

  // ---- 弹幕 danmaku ----

  interface Danmaku {
    /** 自动匹配。只返回确定的那一集，拿不准就返回空列表，配错比没有更糟。 */
    match(q: DanmakuMatch, ctx: CallContext): Returns<Page<DanmakuEpisode>>
    search(q: { keyword: string; cursor?: string }, ctx: CallContext): Returns<Page<DanmakuWork>>
    episodes(q: { workId: string; cursor?: string }, ctx: CallContext): Returns<Page<DanmakuEpisode>>
    fetch(q: { episodeId: string }, ctx: CallContext): Returns<{ comments: DanmakuComment[] }>
  }

  /** next 不为空时，FYMS 会把它放进下一次的 cursor。 */
  interface Page<T> {
    items: T[]
    next?: string
  }

  interface DanmakuMatch {
    title: string
    originalTitle?: string
    year?: number
    /** 电影没有 season 和 episode。0 是特别篇。 */
    season?: number
    episode?: number
    durationMs?: number
    /** 只有文件名，不含目录。 */
    fileName?: string
    externalIds?: Record<string, string>
  }

  interface DanmakuWork {
    id: string
    title: string
    type?: string
    year?: number
    episodeCount?: number
  }

  interface DanmakuEpisode {
    id: string
    workId: string
    workTitle: string
    title: string
    season?: number
    /** 正片的集号。番外、特别篇不要写。 */
    number?: number
  }

  interface DanmakuComment {
    timeMs: number
    mode?: 'scroll' | 'top' | 'bottom'
    /** 0xRRGGBB 对应的整数。 */
    color: number
    text: string
  }

  // ---- 备份存放的地方 backup.target ----

  interface BackupTarget {
    /** 准备上传一份备份。文件由 FYMS 按 request 直接发，不经过插件。 */
    put(q: BackupPut, ctx: CallContext): Returns<{ request: FileRequest; uploadId: string }>
    /** 传完之后核对并改成正式的名字。 */
    putDone(q: BackupPutDone, ctx: CallContext): Returns<{ remoteId: string }>
    list(q: { cursor?: string }, ctx: CallContext): Returns<Page<BackupFile>>
    open(q: { remoteId: string }, ctx: CallContext): Returns<{ request: FileRequest }>
    remove(q: { remoteId: string }, ctx: CallContext): Returns<null>
  }

  interface BackupPut {
    name: string
    size: number
  }

  interface BackupPutDone {
    uploadId: string
    name: string
    /** 对方返回的状态码。0 表示没有传完。 */
    status: number
    headers: Record<string, string>
  }

  interface BackupFile {
    remoteId: string
    name: string
    size: number
    /** Unix 毫秒，不知道写 0。 */
    modifiedAt: number
  }

  /** 地址同样要在允许访问的网站里。method 不写时，上传是 PUT，下载是 GET。 */
  interface FileRequest {
    method?: string
    url: string
    headers?: Record<string, string>
  }

  // ---- 宿主函数 ----

  interface FetchOptions {
    method?: string
    headers?: Record<string, string | number>
    /** 最多 1 MB。 */
    body?: string
    /** 清单 limits.buckets 里的名字。不写时用名为 default 的桶，没有就不限速。 */
    bucket?: string
    /** 写 false 时，轮不到就立刻抛 rate_limited，不排队。 */
    wait?: boolean
    /** 默认 30000，不超过这次调用剩下的时间。 */
    timeoutMs?: number
    /** 写 'base64' 时，body 是 base64，用来取图片等二进制内容。 */
    encoding?: 'base64'
  }

  interface FetchResponse {
    /** 4xx 和 5xx 不抛错，要自己看。 */
    status: number
    /** 跳转之后的地址。 */
    url: string
    /** 名字是标准写法，例如 Content-Type。同名的只留第一个，全部的在 headers_all。 */
    headers: Record<string, string>
    headers_all: Record<string, string[]>
    cookies: Record<string, string>
    /** 最多 8 MB，超过会抛错。 */
    body: string
  }

  interface HtmlNode {
    find(selector: string): HtmlNode[]
    first(selector: string): HtmlNode | null
    text(): string
    attr(name: string): string | null
    html(): string
  }

  interface Http {
    fetch(url: string, options?: FetchOptions): FetchResponse
  }

  /** 每份配置各有一份，互相看不到。值是能转成 JSON 的内容。 */
  interface Store {
    /** 没有或过期时返回 null。 */
    get(key: string): any
    /** ttlSec 不写就不过期。 */
    set(key: string, value: unknown, ttlSec?: number): void
    delete(key: string): void
  }

  interface Html {
    /** 解析一次，反复取值。选择器是 CSS 写法。 */
    parse(text: string): HtmlNode
    /** 返回每个节点的 HTML。 */
    select(text: string, selector: string): string[]
    text(text: string, selector: string): string
    attr(text: string, selector: string, name: string): string
  }

  interface Url {
    /** 把相对地址补全。 */
    resolve(base: string, href: string): string
    path(url: string): string
    /** 编码查询参数里的值，空格变成 +。 */
    queryEscape(text: string): string
    /** 替换 {name} 占位符，不做编码。 */
    expand(template: string, values: Record<string, string | number>): string
  }

  /** 散列都返回小写十六进制。 */
  interface Crypto {
    md5(text: string): string
    sha1(text: string): string
    sha256(text: string): string
    hmacSha256(key: string, text: string): string
    /** data 是 base64。key 是 16、24 或 32 个字节的文字。 */
    aesDecrypt(data: string, key: string, iv: string, mode: 'cbc' | 'ecb'): string
    /** 返回 base64。 */
    aesEncrypt(text: string, key: string, iv: string, mode: 'cbc' | 'ecb'): string
  }

  interface Base64 {
    encode(text: string): string
    decode(text: string): string
  }

  interface Rule {
    /** 用在线规则的表达式取值，例如 'css:a@href'。取到几个就返回几个，只有一个时返回文字。 */
    eval(input: unknown, expression: string): any
  }

  interface Decoders {
    /** 从网页脚本里取出 vplayer 播放器的视频地址。 */
    vplayer(script: string, pageUrl: string): string
  }
}

declare function definePlugin(plugin: Fyms.Plugin): void
/** 这份配置的设置，默认值已经填好，密钥是明文。没填又没有默认值的项不存在。 */
declare const config: Record<string, any>
/** 写进插件日志。一次调用最多 200 行，每行最多 4 KB。用户填的密钥会被自动打码。 */
declare function log(...values: unknown[]): void
declare const http: Fyms.Http
declare const store: Fyms.Store
declare const html: Fyms.Html
declare const url: Fyms.Url
declare const crypto: Fyms.Crypto
declare const base64: Fyms.Base64
declare const rule: Fyms.Rule
declare const decoders: Fyms.Decoders
declare function atob(text: string): string
declare function btoa(text: string): string
