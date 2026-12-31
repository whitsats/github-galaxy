# 星码漫游 · CodeOrbit

输入任意 GitHub 用户名，和 W 帽小鸟一起从星港基地启航，把公开仓库变成一片能着陆、能散步的 3D 星系。

**[在线体验](https://whitsats.github.io/github-galaxy/)** · [观看 21 秒宣传片](https://whitsats.github.io/github-galaxy/codeorbit.mp4) · [MP4 文件](public/codeorbit.mp4)

[![播放星码漫游宣传片，跟随 W 帽小鸟从星港启航，着陆代码星球](docs/previews/codeorbit.webp)](https://whitsats.github.io/github-galaxy/codeorbit.mp4)

打开即可直接游玩，站点内置了 [whitsats 的公开快照](public/whitsats.json) 方便试用。小鸟原型来自 [whitsats Profile](https://github.com/whitsats/whitsats/blob/main/assets/bird_sticker.png)。

## 能逛些什么

- **[3D 星图与时间轴](docs/previews/atlas.jpg)**：每个公开仓库对应一颗星球，Fork 绕在主星旁当卫星，星球大小随代码量变化。可以拖着旋转星系，也能拉底部时间轴回看这些项目是怎么一颗颗建起来的。
- **着陆漫游与小生物**：仓库的编程语言占比会混合出对应的地貌和小生物。着陆后绕着星球走一圈，靠近小生物打个招呼，顺手切不同天色拍张明信片存下来。
- **星球档案馆**里有「仓库时间线」「README」和「贡献者」三处展品。翻开小屋中央的书，按目录阅读项目介绍，遇到其他 GitHub 仓库的链接还可以直接飞过去。时间线能筛选提交、Release 和 PR，贡献者的铭牌会带你去对方的星系。
- **点亮星球**时，星球周围的星光随公开 Star 数量变化。在星球表面或档案馆点击 Star，GitHub 确认后小屋上方会亮起一颗金星，取消 Star 后金星熄灭。爱心收藏仍只保存在本机。
- **我的星座与同好航线**收录公开仓库。在基地打开「我的星座」，可以按最近 Star 的顺序和主语言挑选下一站。在其他人的星图打开「同好航线」，可以看对方的公开 Star，或找出你们共同 Star 的仓库。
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

在右上角「旅行设置 → GitHub Token 授权」中填入个人访问令牌后，浏览器会直连 GitHub GraphQL 和 REST API，可以换上自己的头像、批量读取仓库语言、查看我的星座。Token 默认只在当前会话中保留，勾选记住才会写入 `localStorage`，随时可以清除。

要在应用内 Star 或取消 Star，请使用授权面板里的[创建 Token 链接](https://github.com/settings/personal-access-tokens/new?name=CodeOrbit&starring=write)。链接已预填账户权限 **Starring（读写）**，仓库访问范围保留 Public repositories 即可。已有只读 Token 可以继续浏览，游客和没有写权限的用户也可以前往 GitHub 操作。

星座和同好航线每次向 GitHub 请求最多 100 条 Star 记录，只展示公开仓库。语言筛选和共同 Star 基于已加载的记录，点击「加载更多 Star」可以继续查找。README 在打开时按需读取，支持 Markdown 目录、表格、代码和图片，跳过内嵌 HTML。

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

宣传片沿用了游戏中的森林主题曲，钢琴采样来自 Alexander Holm 的 [Salamander Grand Piano V3](public/audio/piano/LICENSE.txt)（[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)）。
