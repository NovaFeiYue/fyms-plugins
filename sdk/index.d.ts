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
    source?: Source
    music?: Music
    account?: Account
    ai?: Ai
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
    /** 这次调用带着账号，而对方换了登录信息（例如新的 Cookie）时，交回整份新的凭据，FYMS 存下来给以后用。要接口 1.6，旧版会忽略。 */
    credential?: Record<string, any>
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
    /** 这次没有真的去问对方，例如自己限速的额度用完了。不算失败，也不会因此暂停。要接口 1.1。 */
    notAsked?: boolean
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
    /** 站点的内容用什么语言（后台的「服务器语言」），给上游本身分语言的插件参考，例如搜索结果用哪种语言。不是正在看的人的语言，也不影响界面文字。要接口 1.8。 */
    language?: 'zh-CN' | 'zh-TW' | 'en'
    /** 这个 FYMS 的接口版本，例如 1.7。1.7 之前没有，所以有它就能用 1.7 的写法。 */
    host?: string
    callId: string
    /** 这是哪一份配置。 */
    instanceId: string
    /** 最迟什么时候返回，Unix 毫秒。 */
    deadlineMs: number
    /** interactive：用户在等；background：后台任务；probe：测试连接；inspect：只读自己记的状态，这时不能联网。 */
    purpose: 'interactive' | 'background' | 'probe' | 'inspect'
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
    /** 请求没有发出去：限速桶排不上。 */
    notAsked?: boolean
  }

  // ---- 刮削源 metadata ----

  interface Metadata {
    search(q: MetadataSearch, ctx: CallContext): Returns<{ items: MetadataCandidate[] }>
    get(q: MetadataGet, ctx: CallContext): Returns<MetadataDetails>
    /** 连续很多次没有结果时，用一部一定有的片子确认源是不是正常。 */
    probe?(q: {}, ctx: CallContext): Returns<{ hit: boolean }>
    /** 用别的网站的编号换成自己的。清单里写了 lookupKinds 才会调用。换不到时 id 返回空。 */
    lookup?(q: MetadataLookup, ctx: CallContext): Returns<{ id: string }>
    /** 说明各种请求方式现在能不能用，显示在刮削看板上。清单里写了 status 才会调用。只能读 store，不能联网。 */
    status?(q: {}, ctx: CallContext): Returns<{ methods: MetadataMethod[] }>
  }

  interface MetadataLookup {
    /** 编号的种类，例如 tmdb、imdb。 */
    kind: string
    id: string
  }

  interface MetadataMethod {
    name: string
    /** 停到什么时候，Unix 毫秒。不写表示现在能用。不要返回剩余的时间：结果会存 30 秒。 */
    coolUntil?: number
    /** 上次为什么停。 */
    lastError?: string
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
    /** 出品国家和地区。中文名、英文名或两位代码都行，例如 ['中国大陆', 'US']。认不出的会忽略。 */
    countries?: string[]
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

  // ---- 大模型 ai，要接口 1.3 ----

  interface Ai {
    /** 问一次模型。提示词、限额和检查结果由 FYMS 做，这里只管发出去、把结果拿回来。 */
    chat(q: AiChat, ctx: CallContext): Returns<AiAnswer>
    /** 列出能用的模型，给用户参考。 */
    models(q: {}, ctx: CallContext): Returns<{ items: AiModel[] }>
  }

  interface AiChat {
    messages: AiMessage[]
    /** 有时要求返回符合这份 JSON Schema 的 JSON，放在 text 里。 */
    schema?: object
    /** 最多回答多长，按用量单位（token）算。 */
    maxTokens: number
    temperature: number
  }

  interface AiMessage {
    role: 'system' | 'user' | 'assistant'
    content: string
  }

  interface AiAnswer {
    text: string
    /** 实际用的模型。 */
    model: string
    usage: AiUsage
    /** stop：说完了；length：太长被截断；refused：模型或服务商拒绝回答。拒绝不要当成错误抛出，否则会被反复重试。 */
    finish: 'stop' | 'length' | 'refused'
  }

  interface AiUsage {
    input: number
    output: number
    /** 花了多少钱。用户填过单价才有。 */
    cost?: number
  }

  interface AiModel {
    id: string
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

  // ---- 在线源 source ----

  /** 一种引擎，可以服务很多站点。每次调用只管 site.endpoint 这一个地址，换镜像由 FYMS 做。 */
  interface Source {
    /** 这个地址是不是能用的站点。检查新发现的镜像时用。 */
    check(q: { site: SourceSite }, ctx: CallContext): Returns<{ ok: boolean }>
    /** 站点配置里写了分类就不会问。 */
    categories?(q: { site: SourceSite }, ctx: CallContext): Returns<{ items: SourceCategory[] }>
    list(q: { site: SourceSite; category?: string; keyword?: string; page: number; updatedWithinHours?: number }, ctx: CallContext): Returns<SourceList>
    detail(q: { site: SourceSite; id: string }, ctx: CallContext): Returns<SourceDetail>
    /** 取一集的播放地址。空数组表示没有可用的线路。 */
    resolve(q: { site: SourceSite; id: string; episode: string; lines: SourceLine[] }, ctx: CallContext): Returns<{ variants: SourceVariant[] }>
  }

  interface SourceSite {
    id: string
    /** 结尾没有斜杠。 */
    endpoint: string
    referer: string
    userAgent: string
    categories: SourceCategory[]
    /** 站点表单里插件自己的那些项。 */
    config: Record<string, any>
  }

  interface SourceCategory {
    id: string
    name: string
    /** 「全部」这样的分类，等于不分类。 */
    aggregate?: boolean
    /** 不写是普通分类。 */
    kind?: 'topic' | 'collection' | 'creator'
  }

  interface SourceList {
    /** 必须有。空数组表示这个分类到底了，出错时不能用它。 */
    items: SourceTitle[]
    page?: number
    /** 不知道就不写。 */
    pageCount?: number
    total?: number
    /** 这一页就是最后一页。 */
    end?: boolean
  }

  interface SourceTitle {
    externalId: string
    name: string
    kind: 'movie' | 'series'
    year?: number
    categoryId?: string
    categoryName?: string
    poster?: { url: string }
    summary?: string
    region?: string
    remarks?: string
    /** 2024-05-01 或 2024-05-01T08:00:00Z。 */
    upstreamUpdatedAt?: string
    episodeCount?: number
    seasonCount?: number
    actors?: string[]
    directors?: string[]
    tags?: string[]
    code?: string
    studio?: string
    releaseDate?: string
    rating?: number
    runtimeSeconds?: number
    /** 只在 list 里有用：列表已经带着分集时写上，同步就不用再逐部读详情。 */
    playables?: SourcePlayable[]
  }

  interface SourceDetail {
    /** missing：站点明确说没有这部片，多次之后会标成已下架；empty：没给内容，保留已有的资料。 */
    state: 'ok' | 'missing' | 'empty'
    item?: SourceTitle
    playables?: SourcePlayable[]
  }

  interface SourcePlayable {
    /** 电影写 movie，剧集写 e1 或 s2e3。 */
    key: string
    name: string
    lines: SourceLine[]
  }

  interface SourceLine {
    key: string
    name: string
    codec?: string
    /** 插件自己用的内容，取播放地址时原样交回。没有声明 live_resolve 时，它就是播放地址。 */
    ref?: string
  }

  interface SourceVariant {
    key: string
    name: string
    url: string
    codec?: string
    /** 播放时要带的请求头。 */
    headers?: Record<string, string>
  }

  // ---- 音乐源 music（要接口 1.2） ----

  /** 曲库按需请求，不会全量同步。清单里写了哪些能力，就要有对应的方法。 */
  interface Music {
    /** 搜不到时返回空的 items，不要抛 not_found。 */
    search?(q: MusicSearchArgs, ctx: CallContext): Returns<MusicPage>
    /** 综合搜索，几种类型合成一个上游请求。不写时 FYMS 分别调 search。 */
    searchAll?(q: { query: string; limit: number }, ctx: CallContext): Returns<MusicSearchAll>
    suggest?(q: { query: string }, ctx: CallContext): Returns<{ items: string[] }>
    hot?(q: {}, ctx: CallContext): Returns<{ items: MusicHotWord[] }>
    get?(q: MusicItemArgs, ctx: CallContext): Returns<MusicEntity>
    /** 一次最多 50 首。 */
    getTracks?(q: { items: { id: string; hint?: string }[] }, ctx: CallContext): Returns<{ items: MusicEntity[]; missing?: string[] }>
    children?(q: MusicChildrenArgs, ctx: CallContext): Returns<MusicPage>
    /** 没有权限不算出错：返回空的 variants，写上 denied。 */
    resolve?(q: MusicResolveArgs, ctx: CallContext): Returns<MusicResolved>
    /**
     * 下载一张封面之前调用，换成真正能取的地址。取图要带登录信息的写它，cover.url 里就只放不带登录信息的地址。
     * 返回的内容只用这一次，不会存。要接口 1.3。
     */
    image?(q: { url: string }, ctx: CallContext): Returns<{ url: string; headers?: Record<string, string> }>
    browse?(q: MusicBrowseArgs, ctx: CallContext): Returns<MusicBrowsePage>
    /** 清单写了 mv 时必须有。放不了不算出错：返回空的 variants，写上 denied。要接口 1.4。 */
    resolveMv?(q: MusicMvArgs, ctx: CallContext): Returns<MusicMv>
    lyrics?(q: MusicItemArgs, ctx: CallContext): Returns<MusicLyrics>
    /** 一次最多 10 首，results 与 items 一一对应。像的都返回，是不是同一首由 FYMS 判断。清单写了 fillOnly 时必须有。 */
    match?(q: { items: MusicWanted[] }, ctx: CallContext): Returns<{ results: { items: MusicEntity[] }[] }>
    /** 认不出来时 data 是 null。 */
    parseLink?(q: { url: string; cursor?: string }, ctx: CallContext): Returns<MusicLink | null>
    /** 写操作只由管理员点击触发，不要自己重试。 */
    favorite?(q: { items: MusicTarget[]; on: boolean }, ctx: CallContext): Returns<MusicWriteResult>
    isFavorite?(q: { items: MusicTarget[] }, ctx: CallContext): Returns<{ ids: string[] }>
    playlistCreate?(q: { title: string; description?: string }, ctx: CallContext): Returns<{ ref: MusicRef }>
    playlistDelete?(q: { ref: MusicRef }, ctx: CallContext): Returns<null>
    playlistAdd?(q: { ref: MusicRef; items: MusicTarget[] }, ctx: CallContext): Returns<MusicWriteResult>
    playlistRemove?(q: { ref: MusicRef; items: MusicTarget[] }, ctx: CallContext): Returns<MusicWriteResult>
  }

  /** 音质，从低到高。low 约 96k 以下，standard 约 128～192k，high 是更高的有损，lossless 是 16 位无损，hires 是 24 位或更高采样。 */
  type MusicTier = 'low' | 'standard' | 'high' | 'lossless' | 'hires' | 'spatial'
  /** mv 只在清单写了 mv 时用，要接口 1.4。 */
  type MusicType = 'track' | 'album' | 'artist' | 'playlist' | 'chart' | 'radio' | 'mv'

  /** id 是上游不变的编号，隔几年只凭它也要能查详情、取播放地址。别的编号放进 hint，不要编在一起。 */
  interface MusicRef {
    type: MusicType
    id: string
  }

  /** 任何一种内容，由 ref.type 决定哪些字段有用。歌手的 title 是名字，cover 是头像。 */
  interface MusicEntity {
    ref: MusicRef
    title: string
    subtitle?: string
    cover?: MusicImage
    /** 插件自己用的内容，以后调用时原样交回，最多 1 KB。可能没有，也可能是旧的。 */
    hint?: string
    description?: string
    genres?: string[]
    language?: string
    /** 2024、2024-05 或 2024-05-01。 */
    releaseDate?: string
    /** 歌曲、专辑必须有。一位歌手一项，不要合成一个字符串。 */
    artists?: MusicCredit[]

    /** 歌曲：Live、Remix、伴奏等，不要拼进 title。 */
    version?: string
    album?: MusicAlbumRef
    durationMs?: number
    trackNo?: number
    discNo?: number
    isrc?: string
    explicit?: boolean
    /** 上游有哪些音质，只用来显示。 */
    tiers?: MusicTier[]
    /** 听完整版要什么：free、vip、svip、paid、unavailable。只写歌曲本身的，不要按当前账号推算。 */
    access?: string
    /** 按歌词搜索时命中的那一句。 */
    matched?: string
    /** 只在榜单里。 */
    rank?: number
    rankChange?: number
    /** 这首歌的 MV 的编号，没有就不写。列表里就要带上，FYMS 靠它决定出不出现入口。要接口 1.4，旧版会忽略。 */
    mv?: string

    /** 专辑：album、ep、single、live、compilation、soundtrack。 */
    kind?: string
    /** 专辑的唱片公司。 */
    label?: string
    trackCount?: number
    discCount?: number
    albumCount?: number
    aliases?: string[]
    region?: string
    owner?: string
    tags?: string[]
    playCount?: number
    /** Unix 毫秒。 */
    updatedAt?: number
    /** 只在 my.playlists 里：是自己建的，可以加歌删歌。 */
    editable?: boolean
    /** 榜单的前三首。 */
    preview?: MusicPreview[]
  }

  interface MusicCredit {
    id?: string
    name: string
    /** 不写是演唱。composer、lyricist、arranger、producer。 */
    role?: string
    /** 同一位歌手的译名、别名，例如周杰倫的 Jay Chou。只用来认同一首歌，不显示。要接口 1.3。 */
    aliases?: string[]
  }

  interface MusicAlbumRef {
    id?: string
    title: string
    cover?: MusicImage
  }

  interface MusicImage {
    /** 一张够用的图，建议 500 到 800 像素。域名要在清单的 permissions.http 里。 */
    url: string
    /** 地址里用 {size} 占位，换成 sizes 里的一个。 */
    template?: string
    sizes?: number[]
    headers?: Record<string, string>
  }

  interface MusicPreview {
    title: string
    artist: string
  }

  interface MusicFilter {
    key: string
    label: string
    options: MusicOption[]
    /** 当前选中的。 */
    value?: string
  }

  interface MusicOption {
    value: string
    label: string
  }

  interface MusicPage {
    items: MusicEntity[]
    /** 有下一页时写上，原样出现在下一次的 cursor 里。 */
    next?: string
    total?: number
    filters?: MusicFilter[]
    sorts?: MusicOption[]
  }

  interface MusicSection {
    title: string
    /** cards、tracks、circles、banner。不写时按内容决定。 */
    layout?: string
    items: MusicEntity[]
    more?: MusicBrowseRef
  }

  interface MusicBrowseRef {
    node: string
    filters?: Record<string, string>
  }

  /** 只返回 sections 或 items 中的一种。 */
  interface MusicBrowsePage {
    sections?: MusicSection[]
    items?: MusicEntity[]
    next?: string
    total?: number
    filters?: MusicFilter[]
  }

  interface MusicSearchAll {
    best?: MusicEntity
    tracks?: MusicEntity[]
    albums?: MusicEntity[]
    artists?: MusicEntity[]
    playlists?: MusicEntity[]
  }

  interface MusicHotWord {
    text: string
    note?: string
  }

  interface MusicResolved {
    /** 不超过要的档位，从好到差。有地址不等于能下载，FYMS 会逐个试，插件不用先查。 */
    variants: MusicVariant[]
    /** 这首歌、这个账号能选的全部档位，给界面切换音质用。 */
    available?: MusicQuality[]
    denied?: MusicDenied
    /** 这次查到的新 hint。 */
    hint?: string
  }

  interface MusicVariant {
    /** 稳定的档位代号。同一首歌同一个 key 必须是同一份内容，缓存靠它认。 */
    key: string
    tier: MusicTier
    label: string
    url: string
    headers?: Record<string, string>
    /** Unix 毫秒。 */
    expiresAt?: number
    delivery?: MusicDelivery
    media?: MusicMedia
    gain?: MusicGain
    /** 有这一项就表示只是试听片段。 */
    preview?: MusicClip
    /** 不写就不落盘。 */
    cache?: CachePolicy
  }

  interface MusicDelivery {
    /** 播放器不带特别的请求头就能直接访问。 */
    direct?: boolean
    boundTo?: string
  }

  interface MusicMedia {
    container?: string
    codec?: string
    /** 每秒比特。 */
    bitrate?: number
    sampleRate?: number
    bitDepth?: number
    channels?: number
    /** 字节。知道就写上，FYMS 用它判断文件对不对。 */
    size?: number
    durationMs?: number
  }

  interface MusicGain {
    trackDb?: number
    peak?: number
  }

  interface MusicClip {
    startMs?: number
    durationMs?: number
  }

  interface MusicQuality {
    key: string
    tier: MusicTier
    label: string
    size?: number
  }

  interface MusicDenied {
    /** vip、purchase、account、region、removed、other。 */
    reason: string
    message?: string
  }

  interface MusicLyrics {
    /** 没有歌词时是空数组，不要抛 not_found。 */
    documents: MusicLyricDoc[]
    /** 纯音乐。 */
    instrumental?: boolean
  }

  /** lrc 和 lines 写一种。翻译和罗马音各是一份，不用和原文逐行对齐。 */
  interface MusicLyricDoc {
    role: 'original' | 'translation' | 'romanization'
    lang?: string
    timing: 'none' | 'line' | 'word'
    lrc?: string
    lines?: MusicLyricLine[]
    offsetMs?: number
  }

  interface MusicLyricLine {
    startMs: number
    endMs?: number
    text: string
    words?: MusicLyricWord[]
  }

  interface MusicLyricWord {
    /** 从歌曲开头算起，不是从行首。 */
    startMs: number
    durationMs: number
    text: string
  }

  interface MusicWanted {
    title: string
    artists: string[]
    album?: string
    durationMs?: number
    isrc?: string
    /** artists 里这几位的译名、别名，放在一起，不分是哪一位的。只用来认同一首歌，不显示。要接口 1.3。 */
    aliases?: string[]
  }

  /** ref：自己网站的内容。list：别的网站的歌单，只有歌名。写一种。 */
  interface MusicLink {
    ref?: MusicRef
    list?: MusicLinkList
  }

  interface MusicLinkList {
    title: string
    owner?: string
    cover?: MusicImage
    tracks: MusicWanted[]
    next?: string
    total?: number
    /** 要告诉用户的话，直接显示，写在第一页。例如「只能读到前 100 首」。要接口 1.3。 */
    note?: string
  }

  interface MusicTarget {
    ref: MusicRef
    hint?: string
  }

  interface MusicWriteResult {
    /** 成功的 id，已经是那个状态的也算。 */
    done: string[]
    failed?: MusicWriteFailed[]
    /** 上游明确说太频繁时写，多久以后再来。写了以后，这次剩下的都不再发。旧版 FYMS 会忽略。 */
    retryAfterMs?: number
  }

  interface MusicWriteFailed {
    id: string
    message: string
    /** 时间不够等原因，这一项还没有发出去。FYMS 会接着再调一次，只带这些。旧版 FYMS 当成没有写成。 */
    later?: boolean
  }

  interface MusicSearchArgs {
    query: string
    /** track、album、artist、playlist、lyric。lyric 是按歌词找歌。清单写了 mv.search 时还有 mv。 */
    type: string
    cursor?: string
    limit: number
  }

  interface MusicItemArgs {
    ref: MusicRef
    hint?: string
  }

  interface MusicChildrenArgs {
    ref: MusicRef
    /** tracks、albums、similar、versions、playlists。清单写了 mv 时，歌手还有 mvs。不支持的抛 unsupported。 */
    relation: string
    cursor?: string
    limit: number
    sort?: string
    filters?: Record<string, string>
  }

  interface MusicResolveArgs {
    ref: MusicRef
    hint?: string
    /** 用户想要的最高档。 */
    tier: MusicTier
    /** 刚才试过、不能用的 key。 */
    exclude?: string[]
  }

  interface MusicMvArgs {
    ref: MusicRef
    hint?: string
    /** 最高要多清楚，用画面的高度表示，例如 1080。 */
    height: number
    /** 刚才试过、不能用的 key。 */
    exclude?: string[]
  }

  interface MusicMv {
    /** 不超过 height 的几档，从清楚到不清楚。只要能边下边放、能从中间取的 MP4。 */
    variants: MusicMvVariant[]
    /** 能选的全部清晰度，给界面切换用。 */
    available?: MusicMvQuality[]
    denied?: MusicDenied
  }

  interface MusicMvVariant {
    /** 稳定的代号，同一个 MV 同一个 key 必须是同一份内容。 */
    key: string
    height: number
    /** 不写时显示成 1080P 这样。 */
    label?: string
    url: string
    headers?: Record<string, string>
    /** Unix 毫秒。 */
    expiresAt?: number
    /** 不写就当作 h264。别的编码不会用：不是每个浏览器都放得了，FYMS 也不转视频。 */
    codec?: string
    /** 字节。 */
    size?: number
  }

  interface MusicMvQuality {
    height: number
    label?: string
    size?: number
  }

  interface MusicBrowseArgs {
    node: string
    cursor?: string
    limit: number
    filters?: Record<string, string>
  }

  // ---- 账号 account（要接口 1.2） ----

  /** 一份配置登录一个账号，由管理员在插件页操作。凭据由 FYMS 加密保存，调用时从 credential 读。 */
  interface Account {
    methods(q: {}, ctx: CallContext): Returns<{ items: AccountMethod[] }>
    start(q: { method: string }, ctx: CallContext): Returns<AccountStep>
    /** 反复调用，直到 done 或 failed。用户填了表单时，内容在 input 里。 */
    poll(q: { state: string; input?: Record<string, string> }, ctx: CallContext): Returns<AccountStep>
    /** 续期，由 FYMS 按时调用，返回 done 和新的凭据。确实失效了才抛 auth_required，网络不通抛 unavailable。 */
    refresh(q: {}, ctx: CallContext): Returns<AccountStep>
    status(q: {}, ctx: CallContext): Returns<AccountStatus>
    logout?(q: {}, ctx: CallContext): Returns<null>
  }

  interface AccountMethod {
    id: string
    label: string
    /** qrcode、password、sms、cookie、token。 */
    kind: string
    help?: string
  }

  interface AccountStep {
    step: 'form' | 'qrcode' | 'waiting' | 'done' | 'failed'
    /** 下一次 poll 原样交回，最多 8 KB，只留在服务端。不要放在 store 里。 */
    state?: string
    message?: string
    qr?: AccountQR
    form?: AccountField[]
    /** form 的按钮文字，例如「发送验证码」，最多 12 个字，不写是「登录」。写了它，form 可以是空的。要接口 1.7，旧版会忽略。 */
    submit?: string
    /** form 的次要按钮。要接口 1.7，旧版会忽略。 */
    action?: AccountAction
    /** 默认 2000，最少 1000。 */
    pollAfterMs?: number
    /** 二维码什么时候过期，Unix 毫秒。 */
    expiresAt?: number
    /** failed 时写 true，表示只是二维码过期了，页面会自动换一张。要接口 1.5，旧版会忽略。 */
    expired?: boolean
    /** done 时必须有，最多 16 KB。写上 expiresAt（Unix 毫秒）才会自动续期，也可以写 refreshAfter。 */
    credential?: Record<string, any>
    profile?: AccountProfile
  }

  interface AccountQR {
    /** data: 开头的图片。没有图片时写 text，由 FYMS 画。 */
    image?: string
    text?: string
    /** 在手机上可以直接打开的登录地址。 */
    link?: string
  }

  interface AccountField {
    key: string
    label: string
    type: 'text' | 'secret'
    placeholder?: string
  }

  /** 例如「重新发送」。点了它，下一次 poll 的 input 里只有 { [key]: '1' }，没有填的内容。 */
  interface AccountAction {
    key: string
    /** 最多 12 个字。 */
    label: string
    /** 过多久才能点，页面显示倒计时。最多 10 分钟，不写就是马上能点。 */
    waitMs?: number
  }

  interface AccountProfile {
    id?: string
    name: string
    avatar?: string
    /** 直接显示，例如会员名称。 */
    plan?: string
    /** Unix 毫秒。 */
    planExpiresAt?: number
    /** 音乐源用：这个账号能听完整版的 access，例如 ['free', 'vip']。 */
    access?: string[]
  }

  interface AccountStatus {
    state: 'ok' | 'limited' | 'expired'
    profile?: AccountProfile
  }

  // ---- 宿主函数 ----

  interface FetchOptions {
    method?: string
    headers?: Record<string, string | number>
    /** 最多 1 MB。二进制内容用 Uint8Array（要接口 1.2）。 */
    body?: string | Uint8Array
    /** 清单 limits.buckets 里的名字。不写时用名为 default 的桶，没有就不限速。 */
    bucket?: string
    /** 写 false 时，轮不到就立刻抛 rate_limited，不排队。 */
    wait?: boolean
    /** 默认 30000，不超过这次调用剩下的时间。 */
    timeoutMs?: number
    /** 写 'base64' 时，body 是 base64；写 'bytes' 时是 Uint8Array（要接口 1.2）。用来取图片等二进制内容。 */
    encoding?: 'base64' | 'bytes'
    /** 写 'manual' 时不跟随跳转，自己读 Location 和 Set-Cookie。要接口 1.2。 */
    redirect?: 'follow' | 'manual'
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
    /** 最多 8 MB，超过会抛错。encoding 是 'bytes' 时实际是 Uint8Array。 */
    body: any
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

  interface SocketOptions {
    headers?: Record<string, string>
    /** 子协议，例如 ['mqtt']。 */
    protocols?: string[]
    /** 建立连接最多等多久，默认 10000。 */
    timeoutMs?: number
  }

  interface SocketMessage {
    /** 收到的一条：二进制是 Uint8Array，文字是字符串。没有新消息时是 null。 */
    data: Uint8Array | string | null
    /** 已经断开，而且之前收到的都取完了。 */
    closed: boolean
    /** 断开的原因：closed 对方断开，expired 满 5 分钟，too_large 内容太多，gone 没有这条连接。没断时是空的。 */
    reason: string
  }

  /** WebSocket 连接，只有 account 的 start 和 poll 能用。旧版没有 ws，用之前先看 typeof ws。要接口 1.5。 */
  interface Ws {
    /** 只能连清单里写了 ws 的网站，只能用 wss。返回编号，放在 state 里，下一次 poll 接着用。 */
    open(url: string, options?: SocketOptions): string
    /** 文字按文字发，Uint8Array 按二进制发。已经断开时返回 false。 */
    send(id: string, data: Uint8Array | string): boolean
    /** 取最早收到的一条。没有时最多等 waitMs，默认不等，最多 5000。 */
    receive(id: string, waitMs?: number): SocketMessage
    close(id: string): void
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
    /** 要接口 1.1。 */
    hmac(algorithm: 'sha1' | 'sha256' | 'sha512', key: string, text: string, output: 'hex' | 'base64'): string
    /** data 是 base64。key 是 16、24 或 32 个字节的文字。 */
    aesDecrypt(data: string, key: string, iv: string, mode: 'cbc' | 'ecb'): string
    /** 返回 base64。 */
    aesEncrypt(text: string, key: string, iv: string, mode: 'cbc' | 'ecb'): string
    /** 以下按字节处理，要接口 1.2。 */
    digest(algorithm: 'md5' | 'sha1' | 'sha256' | 'sha512', data: Uint8Array | string): Uint8Array
    encrypt(algorithm: 'aes-cbc' | 'aes-ecb', key: Uint8Array, iv: Uint8Array | null, data: Uint8Array, padding?: 'pkcs7' | 'none'): Uint8Array
    decrypt(algorithm: 'aes-cbc' | 'aes-ecb', key: Uint8Array, iv: Uint8Array | null, data: Uint8Array, padding?: 'pkcs7' | 'none'): Uint8Array
  }

  /** 二进制内容的转换，要接口 1.2。base64.decode 返回文字，不是 UTF-8 的内容用这里的。 */
  interface Bytes {
    fromText(text: string, charset?: 'utf-8' | 'gbk' | 'latin1'): Uint8Array
    toText(data: Uint8Array, charset?: 'utf-8' | 'gbk' | 'latin1'): string
    fromHex(text: string): Uint8Array
    toHex(data: Uint8Array): string
    fromBase64(text: string): Uint8Array
    toBase64(data: Uint8Array): string
    /** 安全的随机数，最多 1024 个字节。 */
    random(length: number): Uint8Array
  }

  /** 要接口 1.2。 */
  interface Compress {
    /** 解压后最多 8 MB。 */
    inflate(data: Uint8Array, format: 'zlib' | 'gzip' | 'raw'): Uint8Array
  }

  interface Base64 {
    encode(text: string): string
    decode(text: string): string
  }

  /** 要接口 1.8。旧版没有 fyms 这个对象，先用 typeof fyms 判断。 */
  interface Texts {
    /**
     * 写一句给人看的话，返回普通的字符串，放进哪个字段、和别的文字拼起来都行。code 对应清单 i18n 里 messages 的译文，text 是原文，
     * 参数写成 {name}。没有译文的显示原文。例：fyms.t('vip_needed', '{song} 要开通会员才能听', { song: '晴天' })
     */
    t(code: string, text: string, values?: Record<string, string | number | string[]>): string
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
/** 登录的账号的凭据，只读。没有登录，或这次调用不带账号时是 null。要接口 1.2。 */
declare const credential: Record<string, any> | null
/** 写进插件日志。一次调用最多 200 行，每行最多 4 KB。用户填的密钥会被自动打码。 */
declare function log(...values: unknown[]): void
declare const fyms: Fyms.Texts
declare const http: Fyms.Http
declare const ws: Fyms.Ws
declare const store: Fyms.Store
declare const html: Fyms.Html
declare const url: Fyms.Url
declare const crypto: Fyms.Crypto
declare const bytes: Fyms.Bytes
declare const compress: Fyms.Compress
declare const base64: Fyms.Base64
declare const rule: Fyms.Rule
declare const decoders: Fyms.Decoders
declare function atob(text: string): string
declare function btoa(text: string): string
