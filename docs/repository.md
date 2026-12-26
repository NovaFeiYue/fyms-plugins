# 建自己的插件仓库

插件仓库就是一个网址，放着索引文件 `index.json` 和安装包。用户把索引的地址加到「系统 → 插件 → 仓库」，就能在「发现」里看到你的插件，出了新版本也会收到提示。

任何能放静态文件的地方都行：GitHub Pages、对象存储、自己的网站。

## 生成索引

`fp` 是[十分钟写一个插件](./quickstart.md)里定义的短命令。把要发布的安装包都放进一个目录，再生成索引：

```bash
mkdir -p dist
fp pack plugins/my-danmaku -o dist
fp index dist -name "我的插件"
```

`dist/index.json` 和 `dist/icons/` 就生成好了。名字、说明、图标、更新记录都从安装包里取，不用手写。把整个 `dist` 目录放到网上，用户要添加的地址就是 `index.json` 的地址。

- 旧版本的包尽量留着：用户装着旧版 FYMS 时，会装它能用的最高版本。
- 安装包和索引不在同一个地方时，加 `-base https://files.example.com/plugins`，索引里就写完整地址。
- 再次生成时可以不写 `-name` 和 `-base`，沿用已有索引里的。想改回相对地址，写 `-base .`。

## 格式

```json
{
  "schema": 1,
  "name": "我的插件",
  "plugins": [
    {
      "id": "zhangsan.danmaku",
      "name": "我的弹幕",
      "description": "一句话说明",
      "author": "张三",
      "icon": "icons/zhangsan.danmaku-1.1.0.png",
      "provides": ["danmaku"],
      "versions": [
        {
          "version": "1.1.0",
          "host": ">=1.0",
          "size": 8123,
          "urls": ["zhangsan.danmaku-1.1.0.fyp"],
          "sha256": "64 位小写十六进制",
          "changelog": "- 修好了搜索"
        }
      ]
    }
  ]
}
```

| 字段 | 说明 |
| --- | --- |
| `icon` | 可以不写。没安装时显示的图标，要和索引在同一个网站，要求与[安装包里的](./api.md#图标)相同。由 FYMS 的服务端取回保存，用户的浏览器不会访问你的仓库 |
| `provides` | 可以不写。接了哪些扩展点，用来分类 |
| `replacedBy` | 可以不写。接替它的插件的 `id`，来自清单。接替的那个装得上时，「发现」里不再列出它。只对你自己仓库里的插件有效 |
| `host` | 与清单的 `engines.host` 相同。FYMS 只挑自己能用的最高版本 |
| `urls` | 按顺序尝试，最多 5 个。可以写相对索引的地址，也可以是别的网站的完整地址。索引在公网时，不能指到内网 |
| `sha256` | 用来发现下载不完整。不写就不核对 |
| `changelog` | 显示在升级提示里 |
| `i18n` | 可以不写。名称和说明的译文，来自清单，格式见[多种语言](./api.md#多种语言)，这里只用 `name` 和 `description` |
| `changelogI18n` | 可以不写。`changelog` 的译文，键是语言，来自安装包里的 `CHANGELOG.<语言>.md` |

索引不超过 2 MB，安装包不超过 5 MB，30 秒内要下载完。某个插件或版本写得不对时只跳过它，不影响别的。一个仓库的图标合计不超过 8 MB，超过的显示默认图标。

## 用户那边会怎样

- 每个 FYMS 每 6 小时读一次索引，管理员也可以手动检查。
- 默认只提示有新版本，由用户点升级。用户可以给单个插件打开自动升级；新版本要更多权限（包括换了地址类设置的默认值、要更多存储空间），或要填新的必填设置时，仍要用户确认。
- 自动升级后 10 分钟内如果插件反复崩溃，会退回上一版本，并且不再自动升到这个版本。所以修好以后要换一个更高的版本号，不要悄悄替换原来的包。
- 仓库打不开时，已经装好的插件照常运行。
- 同一个 `id` 的插件在几个仓库里都有时，只提示用户当初安装的那个仓库的新版本。从别的来源换版本，要用户自己确认，保存的密钥和登录的账号也不会带过去，免得别人用相同的 `id` 顶替你的插件。

## 用 GitHub Pages 自动发布

[NovaFeiYue/fyms-plugins](https://github.com/NovaFeiYue/fyms-plugins) 就是一个例子：提 PR 时检查，合并后给新版本打包、更新索引、发布到 GitHub Pages。从空目录开始这样做：

1. 在 GitHub 上建一个公开仓库，把它的 `.github` 目录复制过来。
2. 改 `.github/config.sh` 里的仓库名字。用户在「仓库」里看到的就是它。
3. 把自己的插件放进 `plugins/`，每个一个目录。
4. 到仓库的 Settings → Pages，把 Source 选成 GitHub Actions。要在第一次推送之前选好，否则第一次发布会失败，选好后重新运行就行。
5. 推到 `main`。发布完以后，用户要添加的地址是 `https://你的用户名.github.io/仓库名/index.json`。

安装包和索引在 `packages/` 里，由工作流生成并提交回仓库，不用自己建，也不要手改。`main` 设了保护时，要允许 GitHub Actions 推送。

推送之前想先在本机检查，运行 `bash .github/plugins.sh check`，要有 Docker。
