# 星码漫游 · CodeOrbit

输入任意 GitHub 用户名，和 W 帽小鸟一起从星港基地启航，把公开仓库变成一片能着陆、能散步的 3D 星系。

**在线体验**：https://whitsats.github.io/github-galaxy/

打开即可直接游玩，站点内置了 [whitsats 的公开快照](public/whitsats.json) 方便试用。小鸟原型来自 [whitsats Profile](https://github.com/whitsats/whitsats/blob/main/assets/bird_sticker.png)。

![星码漫游的 3D 时间星图](docs/previews/atlas.jpg)

## 能逛些什么

- **3D 星图与时间轴**：每个公开仓库对应一颗星球，Fork 绕在主星旁当卫星，星球大小随代码量变化。可以拖着旋转星系，也能拉底部时间轴回看这些项目是怎么一颗颗建起来的。
- **着陆漫游与小生物**：仓库的编程语言占比会混合出对应的地貌和小生物。着陆后绕着星球走一圈，靠近小生物打个招呼，顺手切不同天色拍张明信片存下来。
- **星球档案馆**：走进星球上的小屋，按「仓库时间线」和「贡献者」两个分区翻看项目记录。时间线支持筛选提交、Release 和 PR 河段状态并回到当时的河边；在贡献者名单里点对方的铭牌，可以直接飞去下一个人的星系串门。
- **基地收集小屋与热门航线**：回基地进屋翻看徽章、星系纪念章、相册和语言图鉴。不知道去哪儿逛时，从「热门航线」按语言挑近 30 天新建的公开仓库随机出发。

在右上角「旅行设置」里可以开启「减少动态效果」或「轻量画质」；如果当前设备不支持 WebGL 2，依然可以浏览静态星球、仓库列表和档案。

## 常用操作

| 场景 | 操作 |
| --- | --- |
| 星表漫游 | `WASD` / 方向键移动，空格跳跃，触屏拖动行走 |
| 互动与进屋 | 靠近小生物按 `F` 打招呼；靠近档案馆或收集小屋门口按 `E`（或直接点击）进门 |
| 室内探索 | 拖动转视角，点地板或 `WASD` 走动，点击展品或靠近按 `E` 查看，`Esc` 离开 |

## 数据与可选 Token

游客模式由浏览器直接请求 GitHub 公开 REST API，不需要登录或部署后端，也支持在页面里传入 `?user=用户名&repo=仓库名` 直接定位到某颗星球。

如果想避免未登录限流、换上自己的 GitHub 头像，或一次性批量拉取仓库语言，可以在「旅行设置 → GitHub Token 授权」里填入自己的个人访问令牌，切换为浏览器直连 GitHub GraphQL。Token 默认只保留在当前会话中，勾选记住才会写入 `localStorage`，随时可清除；相册、收藏与图鉴都保存在当前浏览器本地。

## 本地运行

需要 Node.js 22.13+ 或 24：

```bash
npm ci
npm run dev
```

启动后访问 `http://localhost:5173/`。其他常用命令：

```bash
npm test          # 单元测试
npm run build     # TypeScript 检查并构建 dist/
npm run preview   # 本地预览构建产物
npm run test:e2e  # Playwright 浏览器测试（需本机 Chrome 与运行中的服务）
```

仓库已配置 [GitHub Actions 工作流](.github/workflows/pages.yml)，推送到 `main` 分支会自动执行测试、构建并发布到 GitHub Pages。

## 协议

本项目采用 [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE) 开源协议。
