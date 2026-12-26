# FYMS 插件

[FYMS](https://hub.docker.com/r/renzhengfei/fyms) 的官方插件仓库，也是写插件的起点：类型文件、模板和文档都在这里。

## 使用插件

新版 FYMS 的「系统 → 插件 → 发现」里就能看到这里的插件，不用另外添加。仓库地址是：

```text
https://novafeiyue.github.io/fyms-plugins/index.json
```

| 插件 | 用途 |
| --- | --- |
| 弹幕（兼容弹弹play） | 自动找弹幕。来源可以是弹弹play 官方，也可以是兼容它接口的服务器 |
| 豆瓣 | 从豆瓣取电影和剧集的中文名、别名、简介、地区、评分和海报 |
| 番组计划 | 从番组计划（Bangumi）取动画的中文名、简介、评分和海报 |
| TVDB | 从 TheTVDB 取剧集的资料、海报和各季海报，要自己的 API 密钥 |
| Fanart | 从 Fanart.tv 补充海报、背景图和各季海报，要自己的 API 密钥 |
| 短剧接口 | 让「在线媒体」能读取提供短剧 JSON 接口的站点，站点自己添加 |
| AI 模型（兼容 OpenAI） | 接入大模型，用来翻译简介。各家云服务或自己架的 Ollama 都行。FYMS 要用 2026-12-24 18:57（UTC）以后的 nightly 镜像 |
| WebDAV | 把 FYMS 的加密备份存到支持 WebDAV 的网盘或 NAS |
| Jellyfin 和 Emby | 浏览和播放自己服务器的音乐，支持专辑、歌手、歌单、封面和歌词 |
| Navidrome（Subsonic） | 把自己的 Navidrome、Gonic、Airsonic 等音乐服务器接进「音乐」。FYMS 要用 2026-12-24 17:30（UTC）以后的 nightly 镜像 |

## 写插件

插件是一个文件夹，里面有 `plugin.json` 和 `main.js`，写普通的 JavaScript，没有构建步骤。

1. [十分钟写一个插件](./docs/quickstart.md)
2. [接口参考](./docs/api.md)
3. [权限说明](./docs/permissions.md)
4. [建自己的插件仓库](./docs/repository.md)：不想把插件放进这里，也可以自己发布

| 目录 | 内容 |
| --- | --- |
| `sdk/` | 类型文件，编辑器用来提示 |
| `templates/` | 弹幕、刮削源、备份、在线源四个模板，带样例数据 |
| `docs/` | 文档 |
| `icons/` | 官方插件和模板的图标：SVG 源文件，和转成 `icon.png` 的脚本 |
| `plugins/` | 插件源码，每个目录一个 |
| `packages/` | 已发布的安装包和索引，由自动发布生成，不要手改 |

接口还在试验阶段，字段可能会改。改了会在插件的 `engines.host` 要求的版本上体现，已经装好的插件不受影响。

## 往这里加插件

1. 照着[十分钟写一个插件](./docs/quickstart.md)写好，放在 `plugins/目录名/`。
2. 写好 `README.md` 和 `CHANGELOG.md`，给用户看。界面有简体中文、繁体中文（台湾用语）和英文，三种都写齐：清单里的 `i18n`，和 `README.en.md`、`README.zh-TW.md`、`CHANGELOG.en.md`、`CHANGELOG.zh-TW.md`，写法见[多种语言](./docs/api.md#多种语言)。画一个 `icon.png`，要求见[接口参考](./docs/api.md#图标)。
3. 提一个 PR。检查会核对清单、语法、方法和版本号。
4. 合并后自动打包、更新索引，几分钟后用户就能看到。

改了已有的插件，要一起改 `plugin.json` 的 `version`，并在 `CHANGELOG.md` 和它的两份译文最上面写这一版改了什么。已经发布的版本不能改内容，只能发新版本。

不要提交密钥、访问令牌、你自己的服务器地址，或真实的片名列表。测试数据用编的。

## 许可证

[MIT](./LICENSE)。插件访问的网站各有自己的使用条款，请自行遵守。
