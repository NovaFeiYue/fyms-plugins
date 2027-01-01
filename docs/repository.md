# 搭建插件仓库

插件仓库由索引文件 `index.json` 和安装包组成，放在任何静态文件服务上都可以，例如 GitHub Pages、对象存储或自己的网站。用户在「系统 → 插件 → 仓库」中添加索引的地址后，「发现」中会列出仓库中的插件，有新版本时也会收到提示。

## 生成索引

`fp` 是[编写第一个插件](./quickstart.md#准备开发环境)中定义的命令别名。把要发布的安装包放在同一个目录中，然后生成索引：

```bash
mkdir -p dist
fp pack plugins/my-danmaku -o dist
fp index dist -name "我的插件"
```

命令会生成 `dist/index.json` 和 `dist/icons/`。插件的名称、说明、图标和更新记录从安装包中读取。把整个 `dist` 目录发布到网站上，用户添加的地址就是 `index.json` 的地址。

- 建议保留旧版本的安装包。用户的 FYMS 版本较低时，会安装它能够使用的最高版本。
- 安装包与索引不在同一个位置时，添加参数 `-base https://files.example.com/plugins`，索引中会写入完整的地址。
- 再次生成索引时，如果省略 `-name` 和 `-base`，会沿用已有索引中的值。要改回相对地址时，使用 `-base .`。

## 索引格式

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
| `icon` | 可选。插件未安装时显示的图标，必须与索引位于同一个网站，格式要求与[安装包中的图标](./api.md#图标)相同。图标由 FYMS 服务器下载并保存，用户的浏览器不会访问你的仓库 |
| `provides` | 可选。插件使用的扩展点，用于分类 |
| `replacedBy` | 可选。替代该插件的新插件的 `id`，取自清单。新插件可以安装时，「发现」中不再显示旧插件。只对同一个仓库中的插件有效 |
| `host` | 与清单中的 `engines.host` 相同。FYMS 只提供自己能够使用的最高版本 |
| `urls` | 下载地址，按顺序尝试，最多 5 个。可以是相对于索引的地址，也可以是其他网站的完整地址。索引位于公网时，不能指向内网地址 |
| `sha256` | 可选。用于校验下载是否完整，省略时不校验 |
| `changelog` | 在升级提示中显示的更新内容 |
| `i18n` | 1.8 起可从清单读取各语言的 `name` 和 `description` |
| `changelogI18n` | 版本的更新记录译文。`fp index` 从 `CHANGELOG.<语言>.md` 读取，按语言保存 |

| 限制 | 上限 |
| --- | --- |
| 索引文件 | 2 MB |
| 单个安装包 | 5 MB，并且必须在 30 秒内下载完成 |
| 一个仓库的图标总大小 | 8 MB，超出部分显示默认图标 |

某个插件或版本的内容不正确时，只跳过该项，不影响其他插件。

## 用户侧的更新行为

- FYMS 每 6 小时读取一次索引，管理员也可以手动检查。
- 默认只提示有新版本，由用户决定是否升级。用户可以为单个插件打开自动升级。新版本需要更多权限，或增加了必填设置时，仍然需要用户确认。
- 自动升级后 10 分钟内，如果插件反复崩溃，会退回到上一个版本，并且不再自动升级到该版本。修复问题后应发布更高的版本号，不要替换已发布的安装包。
- 仓库无法访问时，已安装的插件正常运行。
- 多个仓库中存在相同 `id` 的插件时，只提示用户当初安装的仓库中的新版本。更换来源需要用户确认，并且不会保留密钥和登录的账号，以防止其他人使用相同的 `id` 冒充你的插件。

## 使用 GitHub Pages 自动发布

[NovaFeiYue/fyms-plugins](https://github.com/NovaFeiYue/fyms-plugins) 使用 GitHub Actions 检查 PR，合并后自动打包新版本、更新索引并发布到 GitHub Pages。使用相同配置的步骤：

1. 在 GitHub 上创建一个公开仓库，复制 fyms-plugins 的 `.github` 目录。
2. 修改 `.github/config.sh` 中的仓库名称，它会显示在用户的「仓库」列表中。
3. 把插件放到 `plugins/` 目录中，每个插件一个子目录。
4. 打开仓库的 Settings → Pages，把 Source 设为 GitHub Actions。这一步要在首次推送之前完成，否则首次发布会失败，设置后要重新运行工作流。
5. 推送到 `main` 分支。发布完成后，用户添加的地址是 `https://你的用户名.github.io/仓库名/index.json`。

安装包和索引由工作流生成，并提交到仓库的 `packages/` 目录，不要手动创建或修改。如果 `main` 分支启用了保护规则，要允许 GitHub Actions 推送。

推送之前，在本机运行 `bash .github/plugins.sh check` 检查。这个命令依赖 Docker。
