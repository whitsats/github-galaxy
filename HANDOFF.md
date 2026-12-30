# 星码漫游 · CodeOrbit 开发交接

从 [README](README.md) 启动项目，再对照 [开发计划](docs/开发计划.md) 和 [设计原稿](page://page_5b5203137dc08191a413ec3943568d4d) 第 04、05、06、10 节。本文件保留 2026-12-29 的调试样本，便于逐场景复测。

## 当前入口

- [星港基地](http://localhost:5173/) 可选择小脸和目的地。点「启航出发」到达主人星港，再点「展开 3D 星图」。带 `?user=whitsats&repo=neon-rift` 的链接直接定位仓库，适合复测着陆。
- [页面状态](src/main.tsx) 管理旅程、个人连接和收集小屋。[时间星图](src/Atlas.tsx) 负责选仓库，[场景](src/Stage.tsx) 负责基地、轨道和地表。[相册](src/album.ts) 与 [护照](src/critterTalk.ts) 分别管理明信片和徽章统计。
- [数据访问](src/api.ts) 默认使用游客公开 REST。访客可在「旅行设置」中自行填写 GitHub Token，由浏览器直接查询 GitHub GraphQL。两种模式都展示公开仓库。站点可静态发布。
- 已修复下文记录的穿模、着陆闪回和步频过快三项问题。复查碰撞请看 [球面移动](src/collision.ts) 和 [碰撞测试](tests/collision.test.ts)，复查着陆请看 [飞行时间线](src/layout.ts) 和 [时间线测试](tests/streams.test.ts)。[步行动画](src/Walkers.tsx) 按实际位移推进，并限制每秒摆动频率。

## 历史复现记录

以下三项保留修复前的代码行号、截图、实测数据和当时的修复建议。回归时可沿用复现路线和验收方法。

### 1. 多处穿模，先做全场景排查

用户发现多种物品会穿模。已确认的样本在 [whitsats/neon-rift](http://localhost:5173/?user=whitsats&repo=neon-rift) 糖果星球，进入粉红色下半球后，访客可以直接走进带绿色叶子的红果子，领航员仍站在旁边。见 [用户原图](docs/previews/neon-rift-clipping.png) 和 [本地复现](docs/previews/neon-rift-repro.jpg)。后续浏览过的 [anantn/laminar](http://localhost:5173/?user=anantn&repo=laminar) 可作补充样本，尚未定位这个仓库的具体物件。

![访客头盔穿进红果子，右侧为领航员](docs/previews/neon-rift-clipping.png)

- **已定位的漏项**在 [planets.ts](src/planets.ts) 的 `peachDiorama`，约第 1100 行。下半球四个位置只调用了 `k.place`，没有调用 `k.block`。第四个参数 0.164 是阴影大小。实测四处都缺碰撞范围。红果子复现点的球面坐标为 x=0.63、y=−0.656、z 取正根，缩放 0.972。将镜头对准这里后，访客脚下单位向量与果子中心方向的距离只有 0.000024，已进入模型中心。不同语言会把同一位置的物件变成其他形状。
- **还要检查移动过程**。[Walkers.tsx](src/Walkers.tsx) 先把目标点推出障碍，再把当前位置插值到目标点。即使目标合法，移动路径也可能穿过障碍。重点测快速拖动、相邻障碍、两人相挤、自动寻路、重置、跳跃落地、刚从档案馆返回和低帧率。手动移动和自动寻路应使用同一套净空判断，覆盖鞋、身体与头盔。
- **逐类核对**。[planetKit.ts](src/planetKit.ts) 的 `Kit.block` 记录局部方向和半径。[planet.worker.ts](src/planet.worker.ts) 传输这些数据，[worldBuilder.ts](src/worldBuilder.ts) 在主线程恢复。对照森林、冰雪、糖果和多语言地貌检查房屋、树冠、语言玩具、果实、晶体、路牌、桥栏、闸门及生物。区分能踩的台阶、桥面与不可穿过的实体，避免把整座桥封死。检查 [footing.ts](src/footing.ts) 的脚底采样与 [sites.ts](src/sites.ts) 的引导落点。其余物件当前属于待核对范围。
- **验收**。两人从不同方向接近、绕行和快速越过目标时，逐帧记录最近距离，不能只看停下来的最终点。对比浏览器后台线程与主线程回退两条建模路径，保留用户原图及同机位修复后截图。为遗漏的实体、连续移动和双人避让增加回归测试。

### 2. 着陆时偶发闪回轨道一帧，已经复现

关闭「减少动态效果」，在 neon-rift 正常着陆，返回星图后重复。单独连续测了 5 次，4 次出现飞行计时倒退。以下是一次真实采样，半径以当前视口像素计。页面已经进入行走，3D 场景仍使用飞行阶段，却读到了重置后的起始时间。

| 页面 / 3D 阶段 | 已过时间 | 主星半径 | 火箭显示比例 | 轨道显示比例 |
| --- | ---: | ---: | ---: | ---: |
| flight / flight | 1751 ms | 725 | 0 | 0 |
| walk / flight | 13 ms | 528 | 1 | 0.999 |
| walk / walk | 50 ms | 579 | 0.665 | 0.771 |

- [main.tsx](src/main.tsx) 的 `phaseTo` 触发 React 更新并立即改写共享的 `input.start`。[Stage.tsx](src/Stage.tsx) 内的背景、地形、飞船和 [Walkers.tsx](src/Walkers.tsx) 分别读取它。建议让阶段和开始时间通过同一次状态更新一起传给画布，旧帧仍读到旧时间。同步检查跳过、Esc、快速重进以及语言回填。检查档案馆定位按钮在第一次投影前是否短暂出现在默认位置。
- **验收**。连续正常着陆和跳过，检查同一趟进度不倒退，落地前后火箭与邻星不再重现，主星半径连续，两人不闪隐。性能表仅统计工作耗时，无法发现这个错误。

### 3. 走路时腿部摆动太快

[Walkers.tsx](src/Walkers.tsx) 第 132–195 行用脚点位移累积 `state.travel`，再用 `cycle = state.travel * 70` 驱动 [mascots.ts](src/mascots.ts) 的双腿、摆臂和身体起伏。按住方向键时球面角速度约 0.62 rad/s。若脚点沿大圆跟随，理论上每秒约 6.9 个完整摆腿周期。快速拖动和自动定位还会把位置修正算进步幅。

建议同时调步幅和每秒步频上限，按实际移动速度平滑起停。镜头重置、自动对焦、跳跃和碰撞纠偏要单独处理。验收访客与领航员的直走、斜走、慢拖、急停、跟随和原地转身，分别观察 30、60、120 Hz 下的双腿和鞋底。

### 旧版复现脚本

[旧版只读诊断脚本](docs/diagnostics/landing.mjs) 在独立的 Playwright Chrome 页面里注入采样，指向 5173 开发服务。它依赖旧版 `q.craft` 和 `explorer.copy(normal)` 等代码片段。当前场景已改写，重新使用前需先更新脚本的插桩位置。原复现步骤是先运行 `npm.cmd run dev`，再开一个 PowerShell 终端执行以下命令。

```powershell
node docs/diagnostics/landing.mjs
$env:FRUIT = 'check'
node docs/diagnostics/landing.mjs
Remove-Item Env:FRUIT
```

原脚本不设置 FRUIT 时逐次输出总帧数、首次 walk 的帧索引、flight 内计时倒退次数和切换前后的采样。设置后会用镜头对准一个红果子，输出碰撞登记与人物距离，截图写到本机 `artifacts/apple-check.jpg`。新环境先建 `artifacts` 目录。应用本身不含这些调试接口。

## 启动和回归样本

- React 19、Vite 7、TypeScript、Three.js 与 React Three Fiber。Windows PowerShell 下可用 Node 24，首次运行 `npm.cmd ci`。浏览器测试和缩略图脚本使用本机 Chrome。
- 执行 `npm.cmd run dev` 打开 [开发服务器](http://localhost:5173/)。执行 `npm.cmd run build` 后用 `npm.cmd run preview` 查看 [构建预览](http://localhost:4173/)。预览仅反映上一次构建。
- 穿模和闪烁先测 neon-rift。常规性能基线用 [whitsats / dsh-composer-pet](http://localhost:5173/?user=whitsats&repo=dsh-composer-pet)。PR 离线样本用 [whitsats / whitsats](http://localhost:5173/?user=whitsats&repo=whitsats)，再测 [Youyuxi / amanda](http://localhost:5173/?user=Youyuxi&repo=amanda) 一类需要实时补语言数据的项目。
- 历史截图包括 [入口](docs/previews/intro.jpg)、[外围轨道](docs/previews/orbit.jpg)、[时间星图](docs/previews/atlas.jpg)、[三语言地表](docs/previews/hello.jpg)、[头盔](docs/previews/helmets.jpg)、[窄屏](docs/previews/smallland.jpg)。临时脚本在本机 `artifacts/`，该目录已被 Git 忽略。

## 1 · 切换卡顿与镜头连续性

### 已做的修改

- [飞行时间线](src/layout.ts) 用 `FLIGHT_MS` 控制时长。[页面状态](src/main.tsx) 将阶段与起始时间一起传给 3D 场景。迟到的语言响应只刷新图鉴与模型。减少动态效果可直接着陆。
- [浏览器 Web Worker](src/planet.worker.ts) 生成地貌与植被，通过 Transferable 返回几何数据。[调度器](src/worldBuilder.ts) 优先生成主星，忽略过期任务，浏览器不支持后台线程时回退到主线程。
- [场景](src/Stage.tsx) 在相邻槽位复用同一个仓库的模型，短时保留退场星球，精确语言比例返回前保留原地貌。地表朝向、档案镜头和地貌生长分别平滑过渡。[两位宇航员](src/Walkers.tsx) 常驻并预编译材质。改掉了首次着陆造成掉帧的全屏光晕与操作条模糊。
- 常规画质首次进入不超过 120 个仓库的星系时，在地形准备期间展示真实星图。星图就绪不额外等待，保留一张 [星云画布](src/Nebula.tsx)。轻量模式、减少动画和超大星系跳过此预览，首开完整星图的性能需要另测。

### 历史对照测量

执行 `npm.cmd run build` 后启动 4173 构建预览，再运行 [测速脚本](scripts/motion.mjs) 对应的 `npm.cmd run test:motion`。默认 whitsats/dsh-composer-pet。设置 `$env:REPO='whitsats'` 可测带 PR 的快照。下表是旧版在 1000 × 720 无头 Chrome 下的测量，单位为毫秒，数值为各阶段最大的 requestAnimationFrame 间隔，四舍五入。首屏准备时间不在表内。当前版本应重新测量。

| 路线 | 优化前 | 优化后默认星球 | 优化后带 PR 星球 |
| --- | ---: | ---: | ---: |
| 下一颗 | 217 | 33 | 25 |
| 上一颗 | 250 | 33 | 25 |
| 首次着陆 | 267 | 50 | 42 |
| 进入档案 | 33 | 33 | 25 |
| 退出档案 | 150 | 9 | 9 |
| 返回轨道 | 58 | 17 | 9 |
| 展开时间星图 | 350 | 50 | 50 |
| 退出时间星图 | 192 | 9 | 9 |

时间星图两项的基线是在解决主要着陆问题后单独补测的。默认星球的首次着陆仍录到一次主线程长任务。数据只反映本机样本，仍需真机确认触控快速反向、首屏网络较慢、长时间切换仓库和图形上下文恢复。

## 2 · PR 河流与大仓库

**每颗星球同时最多四段支流。** [河段计算](src/streams.ts) 按 PR URL 固定分组。游标以前的同一 URL 仅计一次，每段取最近一次事件作为闸门状态。点击闸门回查事件，可切换「只看本段」，查看待处理、合并、关闭未合并的数量。时间倒退时不会预先泄露合并结果。分组只代表可视化位置，不能据此推断分支拓扑。

打开 [yt-dlp/yt-dlp 本地星球](http://localhost:5173/?user=yt-dlp&repo=yt-dlp)，着陆后进档案馆，筛选「合流闸门」。本机 Chrome 免登录实际读到最近 100 条 PR，56 条已合并、29 条开放、15 条关闭未合并。每条各有创建记录，加上 71 条终态，共 171 个时间事件。统计仅代表本次窗口，下一次请求可能变化。

| 样本 | 实际记录 | 原型期望 |
| --- | --- | --- |
| [#18315](https://github.com/yt-dlp/yt-dlp/pull/18315) | 2026-12-22 19:32 UTC 创建，19:42 合入 master | 同一处半开的闸门放水，支流汇入主河 |
| [#18347](https://github.com/yt-dlp/yt-dlp/pull/18347) | 采样时仍开放 | 半开闸门，保留待处理状态 |
| [#18350](https://github.com/yt-dlp/yt-dlp/pull/18350) | 已关闭且无 merged_at | 保留可追溯的干河道 |

对照截图为 [创建时](docs/previews/pr-baseline-0.jpg) 和 [合并后](docs/previews/pr-baseline-1.jpg)。当时位于第 154 和 155 条，定位时应使用 PR URL 和状态。次选 [pallets/flask](https://github.com/pallets/flask/pulls)，另一次采样最近 100 条含 6 条合并、94 条未合并关闭，缺开放样本。

历史样本截图为 [#18315 等待](docs/previews/pr-open.jpg)、[#18315 汇入](docs/previews/pr-merged.jpg)、[#18350 干河道](docs/previews/pr-dry.jpg)、[走到河边](docs/previews/pr-visit.jpg) 和 [手机视口](docs/previews/pr-mobile.jpg)。可从原始链接核对时间。回看时左上角会标出所选 PR 和状态，点击可退出回看。

- [公开请求](src/api.ts) 在游客模式下使用 REST，首次查询档案最多读取最近 100 条 PR，从响应获取 head.ref、base.ref 和 default_branch。Token 模式直接查询 GitHub GraphQL，最多读取最近 10 条 PR，保留 headRefName、baseRefName 和默认分支名。只有提交支持加载更早记录。
- [支流](src/Rivers.tsx) 按真实球面采样河床，避开主要树木与建筑。水面按已知事件推进或退回。只有目标与已知默认分支一致的合并才连入主河。其他目标或缺失分支信息时支流独立。冰雪与糖果地表使用各自的海岸或糖霜边缘。地貌表达协作，不复原历史代码树。
- [时间地标](src/TimelineLandmarks.tsx) 与 [档案](src/Archive.tsx) 双向定位。里程碑按链接保留山峰位置，关闭时由云变旗。密集地标用时间分组，允许同一区域先后显示不同记录。已实现地表走到选定闸口，普通关闭档案会回到原来位置。
- [单元测试](tests/streams.test.ts) 包括无 PR、重复 URL、状态倒退、未知分支、非默认目标、1 万条合成 PR 仍只有 4 段。浏览器另测 100 条 PR。1 万条只用于逻辑压力测试，未从 GitHub 读取 1 万条历史，也没有渲染 1 万行列表。

## 3 · 小鸟和其余原型差距

- W 帽小鸟保留 Profile 原型。[绒毛与织纹](src/birdFabric.ts) 已用于 [身体和翅膀](src/mascots.ts)，压低亮部、收短边缘绒毛、增加帽徽对比。已检查 [近景与小尺寸](docs/previews/bird.png)、[星系入口](docs/previews/intro.jpg) 和 [太空港](docs/previews/bye.jpg)。
- 仍需完善 Tag 年代碑、状态筛选和更早 PR 的按需分页。检查少数冰雪地形的树冠遮挡、时间地标和河段相交，以及不同地表的水边细节。
- 已有基地启航、星港迎接、时间星图、着陆陪行、伙伴对话、明信片和返程。复测时可从同一基地连续拜访多个星系，再检查收集小屋。
- 后续可考虑可驾驶飞船、作者故事墙与策展。当前只展示公开仓库。

## 4 · 保留的决定和验证状态

- 一仓一星，Fork 是卫星。按代码字节数对数缩放，按多语言比例在同一球面融合地表、植被和角色。三类基础地貌、20 种语言伙伴，主星最多显示 8 种。Python 小蟒蛇、PHP 小象、Ruby 红宝石。默认快照 27 个非 Fork 和 1 个 Fork。头盔内置头像，访客和主人在同一个 3D 场景，进入别人的宇宙时保留访客、收藏与图鉴。
- 游客按需读取仓库语言与历史。连接 GitHub Token 后可选择个人头像，并批量查询公开仓库和语言。Token 默认只保留在当前浏览器会话，选择记住后写入本地存储。贡献者和更早提交继续使用 REST。额度提示取自 GitHub 响应。
- [数据测试](tests/api.test.ts) 使用模拟请求检查连接、过期和缓存。浏览器验收另查窄屏操作、禁用存储、无 WebGL 2 和切换星系后的状态。以当前检出的版本重新运行以下命令，线上发布和真机性能单独验收。

### 常用命令

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run dev
```

开发服务运行后，在另一个终端执行以下命令。若改了模型或默认快照，运行 `npm.cmd run portraits` 重烘焙预览并重新构建。

```powershell
npm.cmd run test:e2e -- --reporter=line
```

[README](README.md) 有部署与启动细节。浏览器测试模拟外部请求，须另行检查一次真实公开仓库。
