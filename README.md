# 小小代码宇宙 · GitHub Galaxy

无需登录，输入任意 GitHub 用户名即可探索由公开仓库组成的 3D 星系。默认星系使用 whitsats 的公开数据快照，W 帽小鸟来自 [作者的 Profile](https://github.com/whitsats/whitsats/blob/main/assets/bird_sticker.png)。

[开发交接与下一轮优先级](HANDOFF.md) · [开发计划与验收清单](docs/开发计划.md) · [完整星图](docs/previews/atlas.jpg) · [地表漫游](docs/previews/hello.jpg) · [头盔近景](docs/previews/helmets.jpg)

![whitsats 的星系入口](docs/previews/intro.jpg)

## 怎么玩

- 点左上角的用户名或右下角的「探索宇宙」，输入 GitHub ID。想更新 whitsats 的快照时，在同一窗口点击刷新。
- 拖动中央星球旋转，点两侧星球切换。滚轮向后拉远，或点「星图」浏览全部仓库。拖动底部日期查看不同年份的星系。
- 点「着陆探索」后用 WASD、方向键或触屏拖动探索，空格跳跃。点击右侧语言名寻找生物，按 E 或点「进入档案馆」查看项目记录。
- 在档案里筛选「合流闸门」，回放 PR 的创建、合并和关闭。点星球上的闸门可定位记录，用「只看本段」查看这一段的 PR，用「到河边」走到当时的闸口。地表左上角的回看标签可以退出历史状态。
- 右上角的旅行设置可以减少动画或降低画质。设备没有 WebGL 2 时可浏览静态星球、仓库列表和档案。

## 技术方案

| 部分 | 选择与边界 |
| --- | --- |
| 前端 | React 19、TypeScript、Vite，GitHub Pages 静态发布，使用相对资源路径 |
| 世界 | Three.js、React Three Fiber，浏览器 Web Worker 在后台生成地貌和植被，飞行与着陆共用一条时间线 |
| 游客 | 浏览器直接读取 GitHub REST 公开接口。先加载仓库，按需补齐语言和事件，限流时保留已载入内容 |
| 可选扩展 | 如需访客个人头像和 GraphQL 批量查询，可单独启用 Cloudflare Worker。默认不启用 |
| 存储 | IndexedDB 缓存公开记录，访客的收藏和偏好保存在当前浏览器。无需数据库 |
| 作品 | 一仓一星，Fork 为卫星，按语言代码总字节数对数缩放。主题依据语言占比融合，缺少数据时不虚构创作经历 |
| 角色 | W 帽鸟由像素形态穿越星门变成立体伙伴。星系主人使用公开头像，访客独立呈现 |

## 本地使用

使用 Node.js 22.13+ 或 24，执行 `npm ci`、`npm run dev`。访问 [本地星系](http://localhost:5173/)。执行 `npm test` 和 `npm run build` 验证，再用 `npm run preview` 查看产物。

在本机安装 Chrome 后，可在开发服务器运行时执行 `npm run test:e2e`。设置 `PREVIEW_URL=http://localhost:4173/` 可对预览服务器运行相同的浏览器测试。测试中的外部请求使用模拟响应。

用 `npm run test:motion` 测量生产预览的场景切换。默认访问 4173 端口的 whitsats 快照，设置 `REPO=whitsats` 可复测带 PR 的星球。报告记录动画帧间隔和主线程长任务，浏览器与设备会影响结果。

## 大仓库的河流

公开 REST 模式首次进入档案时读取最近 100 条 PR，使用已有响应中的来源和目标分支。每条 PR 用 URL 固定到四个河段之一。同一条 PR 的创建和终态只计一次。每段闸门显示游标之前最近一次事件，选中具体记录就能看到它当时的状态。只有目标与已知默认分支一致的合并才流向主河。河段是为了阅读记录所做的分组，不能据此推断 Git 分支拓扑。

打开 [yt-dlp 示例](http://localhost:5173/?user=yt-dlp&repo=yt-dlp)，或直接查看 [等待合并](docs/previews/pr-open.jpg)、[汇入主河](docs/previews/pr-merged.jpg)、[关闭未合并](docs/previews/pr-dry.jpg) 和 [走到河边](docs/previews/pr-visit.jpg)。

修改模型、语言配色或 `public/whitsats.json` 后，运行 `npm run portraits` 生成快照星球和图鉴的 WebP 缩略图。该命令会启动临时 Vite 服务，调用本机 Chrome 和项目里的 Three.js 模型离线渲染。其他用户依靠浏览器在查看多语言仓库时生成预览。

## 部署

在 GitHub 的 Pages 设置里选择 GitHub Actions，将代码推到 main。工作流发布 dist 目录。默认留空 `VITE_WORKER_URL`，无需 Cloudflare 账号、OAuth App 或访问令牌。访客可以直接搜索、着陆、查阅历史和访问贡献者的宇宙。收藏与图鉴保存在本机浏览器。

### 可选扩展

如果以后需要访客使用自己的 GitHub 头像或批量查询语言组成，可按照 [Worker 配置](worker/README.md) 部署服务，再将公网 Worker 根地址设为 GitHub Actions 仓库变量 `VITE_WORKER_URL` 并重新构建。本地开发可在 .env.local 设置同名变量。该 URL 会公开，切勿写入密钥。配置后「旅行设置」会多出一个可选登录入口。
