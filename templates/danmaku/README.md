# 弹幕模板

从你自己放在网上的文件里找弹幕。

目录文件是 JSON，弹幕文件是 B 站的 XML 格式，地址相对目录文件：

```json
{
  "works": [
    {
      "id": "demo", "title": "示例剧", "year": 2024,
      "episodes": [{ "file": "demo-1.xml", "title": "第 1 集", "season": 1, "number": 1 }]
    }
  ]
}
```

文件放在家里的服务器上时，要在「权限」里打开「允许访问内网」。
