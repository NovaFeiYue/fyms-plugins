# 十分钟写一个插件

插件是一个文件夹，里面有清单 `plugin.json` 和代码 `main.js`，都是普通文本，不用安装依赖，也没有构建步骤。这里用弹幕插件举例，刮削源、备份和在线源的做法相同。

## 准备

- Docker，用 FYMS 的镜像来检查、试跑和打包。不用启动 FYMS 服务，也不用数据库。
- 任意编辑器。VS Code 会读类型文件，写的时候有提示。
- Python 3，只在用模板的样例数据试跑时要。

先定义一个短命令，后面都用它：

```bash
fp() { docker run --rm -it --user "$(id -u):$(id -g)" --network host -v "$PWD:/work" -w /work novafeiyue/fyms:sha-c8dc967@sha256:cef7f3e3c90b2451de2777af5032c3e2e0d605afc76ebd2845b5632a8a04226b plugin "$@"; }
```

Windows 的 PowerShell 写成：

```powershell
function fp { docker run --rm -it -v "${PWD}:/work" -w /work novafeiyue/fyms:sha-c8dc967@sha256:cef7f3e3c90b2451de2777af5032c3e2e0d605afc76ebd2845b5632a8a04226b plugin @args }
```

运行 `fp help`，看到「用法：fyms plugin」就是装对了。

示例和仓库的自动检查用的是同一个镜像，配置在 `.github/config.sh` 里。`@sha256:` 后面是多平台镜像的摘要，即使标签指向了新版本，拉取的仍是这里指定的版本。

## 1. 复制模板

模板在 [templates](../templates/)：

| 目录 | 用途 |
| --- | --- |
| `danmaku` | 弹幕来源 |
| `metadata` | 刮削源 |
| `backup` | 备份存放的地方 |
| `source` | 在线源 |

把整个仓库下载下来，在 `plugins/` 旁边照着放，类型文件的相对路径就不用改：

```bash
cp -r templates/danmaku plugins/my-danmaku
```

## 2. 改清单

打开 `plugins/my-danmaku/plugin.json`，至少改这几项：

- `id`：全世界唯一，用你自己的名字开头，例如 `zhangsan.danmaku`。只用小写字母、数字、连字符，中间用点隔开。发布后不能改，改了就是另一个插件。
- `name`、`description`、`author`：显示给用户看。
- `permissions.http`：要访问哪些网站，写上原因。没写的网站访问不了。用户在 `url` 类设置里填的地址不用写。

再把 `icon.png` 换成自己的图标，要求见[接口参考](./api.md#图标)。

## 3. 试跑

模板的 `sample/` 里有样例数据。开一个窗口，把它放到本机的 8000 端口：

```bash
python3 -m http.server 8000 -d templates/danmaku/sample
```

Windows 上没有 `python3` 这个命令时用 `py`。

在插件目录里新建 `settings.local.json`，相当于用户在页面上填的设置。它不会打进包，里面有密钥时不要提交到仓库：

```json
{ "catalog": "http://127.0.0.1:8000/catalog.json" }
```

Windows 和 macOS 上，容器里的 `127.0.0.1` 不是你的电脑，写成 `http://host.docker.internal:8000/catalog.json`。

开始试跑。`-lan` 表示允许访问内网，因为样例在本机上：

```bash
fp dev plugins/my-danmaku -lan
```

输入方法名和参数就能调用。方法名是「扩展点.方法」，顶层的方法直接写名字：

```text
> test
请求  GET http://127.0.0.1:8000/catalog.json  200  280 字节  4ms
返回  61ms
{
  "message": "连接正常，目录里有 1 部作品"
}
> danmaku.match {"title":"示例剧","season":1,"episode":1}
> danmaku.fetch {"episodeId":"demo-1.xml"}
```

改完代码不用重启，直接再调一次就是新的。`log(...)` 写的内容也会显示在这里。`store` 只在这次试跑里有效，退出就清空。

- 请求的网址不显示 `?` 后面的内容，因为里面常有密钥。用时包括限速排队的时间。
- 返回的字段写错时会说明：「错误」表示 FYMS 读不了，会当成出错；「提醒」表示有内容会被忽略或丢掉。

只想调一次时，用 `-call` 和 `-args`，调完就退出，出错时退出码是 1。`-timeout` 改一次调用的期限，默认 20 秒。例如刮削源：

```bash
fp dev plugins/my-source -call metadata.search -args '{"media":"movie","title":"花样年华","year":2000,"secondary":false}'
fp dev plugins/my-source -call metadata.get -args '{"media":"movie","id":"1","secondary":false}'
```

## 4. 写自己的逻辑

`main.js` 的基本样子：

```js
definePlugin({
  danmaku: {
    match(q, ctx) {
      const response = http.fetch('https://api.example.com/match?title=' + url.queryEscape(q.title))
      if (response.status !== 200) {
        return { ok: false, error: { code: 'unavailable', message: '服务器返回 ' + response.status } }
      }
      return { ok: true, data: { items: JSON.parse(response.body) } }
    },
    // search、episodes、fetch
  },
  test() { return { ok: true, data: { message: '连接正常' } } },
})
```

三件最容易写错的事：

1. **没找到和出错不能混。** 没找到返回空列表，或错误代码 `not_found`，FYMS 会记住一段时间不再问。网站打不开、返回 500、内容看不懂，都是出错，用 `unavailable`，稍后会再试。
2. **顶层代码每次调用都会执行一遍。** 请求和计算放在方法里。设置还没填时，顶层代码也要能执行完。
3. **没有 `fetch`、`setTimeout`、`require`。** 能用的函数见[接口参考](./api.md)。`http.fetch` 直接返回结果，不用 `await`。

想让繁体中文和英文的界面也看得懂，给文字带上译文，模板里已经做好了，写法见[多种语言](./api.md#多种语言)。

## 5. 检查和打包

```bash
fp check plugins/my-danmaku
fp pack plugins/my-danmaku
```

当前目录里会多出一个安装包，名字是 `id` 加版本号，例如 `zhangsan.danmaku-1.0.0.fyp`。

在 FYMS 后台的「系统 → 插件」点「安装 .fyp 文件」，选这个文件。安装前会列出它要访问哪些网站，确认后填好设置，点「测试连接」。

装好以后还要做什么，看插件的用途：

| 扩展点 | 装好以后 |
| --- | --- |
| `danmaku` | 不用再设置，播放时按插件配置的添加先后询问 |
| `metadata` | 自动启用，排在同类来源的最后。要提前，到「设置 → 数据源与优先级」调整顺序 |
| `backup.target` | 到「系统 → 维护 → 备份与恢复」新建计划时选它 |
| `source` | 到「在线媒体 → 站点」添加站点，类型选它的名称 |

## 6. 发新版本

改 `plugin.json` 的 `version`，在 `CHANGELOG.md` 最上面加一段 `## 新版本号`，再打包。内容变了就要改版本号：用户装的是不是新的，只看版本号。

想让别人能在插件页里直接安装、收到更新，见[建自己的插件仓库](./repository.md)。
