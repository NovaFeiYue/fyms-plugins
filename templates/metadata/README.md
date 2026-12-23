# 刮削源模板

从你自己整理的片单里取影片资料。

片单是 JSON 文件，`media` 写 `movie` 或 `series`，海报地址相对片单文件：

```json
{
  "films": [
    {
      "id": "1", "media": "movie", "title": "示例电影", "year": 2024,
      "overview": "一句话简介", "genres": ["剧情"], "poster": "posters/1.jpg"
    }
  ]
}
```

装好以后自动启用，排在同类来源的最后。要提前，到「元数据 → 刮削配置」调整顺序。
