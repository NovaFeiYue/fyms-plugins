# 在线源模板

在「在线媒体」里浏览和播放你自己放在网上的片子。

站点是一个目录，里面有一份片单 `titles.json`，海报和视频的地址相对这个目录：

```json
{
  "films": [
    { "id": "1", "title": "示例电影", "year": 2024, "category": "电影", "files": ["videos/1.mp4"] },
    { "id": "2", "title": "示例剧", "category": "剧集", "files": ["videos/2-1.mp4", "videos/2-2.mp4"] }
  ]
}
```

装好以后到「在线媒体 → 站点」添加站点，类型选「片单文件」。站点地址要用 HTTPS 和域名。
