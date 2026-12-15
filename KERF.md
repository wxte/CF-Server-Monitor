# Kerf Status 部署指南

在 `custom` 分支上部署。两个入口共用同一个 Worker、D1、Durable Object 和探针上报地址。切换前台时保持 Worker 地址与数据库绑定不变，无需重装探针。

| 用途 | 全部用 Cloudflare | Vercel 前端 + Cloudflare 后端 |
| --- | --- | --- |
| 打开面板 | Worker 域名 | Vercel 自定义域名 |
| 前台和后台 | Worker 内置 Vue 页面 | Vercel 静态 Vue 页面 |
| 初始数据、历史记录、实时推送 | 同域 Worker | 浏览器直连同一个 Worker |
| 节点上报、数据库、告警 | Worker | Worker |

## 先部署 Worker

1. 按 [原项目的准备步骤](README.md#快速部署) 创建或复用 D1 和 Worker。选择这个 Fork 的 `custom` 分支，保留已有生产数据库的名称、ID 和绑定。全新安装需要配置 `API_SECRET` 等 Worker 变量。
2. Cloudflare Workers Builds 使用 `npm run build:frontend` 构建，部署命令为 `npx wrangler deploy`。输出包含 `dist/dashboard.html`。如采用 GitHub Actions，在 Actions 中选 Deploy to Cloudflare Workers，手动选择 `custom` 运行。原版工作流的推送触发器仍指向 `main`，避免让它与定制版同时部署到同一个 Worker。
3. 在 Worker 域名打开 `/admin`。选择内置主题，以免已有的第三方主题覆盖首页。已有站点会保留原站名，需改名时到「设置 → 外观」修改标题并保存。默认名称为 Kerf Status，默认图标为 `public/files/logo.svg`。小图标可在后台设置 favicon，建议使用 HTTPS 图片地址或编码后不超过 32 KiB 的图片。过大的内嵌图标不会随配置传给静态站点。
4. 仅使用 Cloudflare 时，到这里即可。Worker 的 `API_BASE` 留空。用 Worker 域名打开首页和详情页并确认实时推送。

## Kerf 主题设置

登录后台，进入「主题商店」，在内置主题卡片的「使用中」旁点击「Kerf 主题设置」。切换到其他主题时按钮隐藏。保存后刷新已打开的首页和详情页即可。「重置」只修改当前草稿，点击保存才会写入 D1。公告、副标题和页脚均为公开文本。

| 分区 | 可调项目 |
| --- | --- |
| 首页 | 大标题（留空跟随站点名）、副标题、公告、点阵世界地图 |
| 终端 | 显示报告、报告行数（1–20）、命令输入 |
| 节点 | 卡片或列表、国家代码或彩色或灰色国旗、价格、延迟、规格清单、到期提醒 |
| 外观 | 黑白、绿、蓝、琥珀、紫、玫红六种强调色及页脚说明 |

- 设置保存在 `theme_options.kerf`，与首页原有的线路数量和配色预设共存。站点的价格和到期显示开关仍然优先。到期提醒覆盖已过期和未来 7 天的节点，规格清单仅用于卡片。
- 首页提供「卡片、环形图、列表、表格、地图」五种视图。五种视图共用页眉、概览、分组与统计，切换时保留分组、地区、搜索和排序。列表使用 Kerf 紧凑行，表格可横向滚动。主题设置控制默认布局，访客切换后会在当前浏览器记住选择。
- 统计区显示当前分组的在线和离线台数、累计收发流量、在线节点实时上下行速率。首页不再显示剩余价值或请求汇率。节点价格、到期提示和本期流量配额仍由原设置控制。
- 点阵地图开关只控制首页标题区的地图。延迟折线直接复用 CF 面板的历史数据窗口（默认 2 小时），没有历史数据时只显示已有读数。关闭终端仍保留同步时间与手动刷新。
- 输入框只处理本页的显示命令。按 / 聚焦，按上下键翻历史。`help` 列出命令，`sort cpu` 排序，`grep JP` 筛选，`top 10` 调整终端行数，`ping JP` 查看已有延迟，`diff "Tokyo North" Osaka` 对比两台的首条共同线路。`theme` 切换明暗，`neofetch` 查看在线数，`clear` 清空筛选、排序和临时行数。

## 手机端操作

- 点击顶部「节点 ↓」直达列表，点击半圆图标切换语言、明暗和线路配色。Kerf 的 15 项设置仍在后台「主题商店 → 内置主题 → Kerf 主题设置」。
- 从节点列表或顶部报告进入详情，再返回首页，会尽量恢复刚才查看的位置、分组、地区、搜索词、排序和报告行数。这些浏览状态只保留在当前页面的内存里。
- 窄屏下，后台每台服务器单独显示为一张卡片。点击「展开」查看分组、费用、流量等信息。底部依次是复制安装命令、编辑和删除，批量操作先勾选节点。

## 可选的 Vercel 前端

假定 Worker 位于 `https://api.example.com`，前端位于 `https://status.example.com`。替换为真实地址，不含路径或结尾斜杠。

| 设置位置 | 变量 | 示例值 |
| --- | --- | --- |
| Worker 运行时或原部署工作流的同名 Secret | `CORS_ALLOWED_ORIGINS` | `https://status.example.com` |
| Vercel 构建环境 | `API_BASE` | `https://api.example.com` |

- 在 Vercel 导入同一个仓库，生产分支选 `custom`，根目录选仓库根目录。`vercel.json` 已配置构建命令 `npm run build:vercel`、输出目录 `dist`、静态资源缓存和 `/admin` 路由。缺少有效的 HTTPS API 地址时，构建会停止并提示。
- Vercel 只需要公开的 API 地址。不要把 Worker 密钥、登录密码或 Cloudflare Token 填入前端变量。更新构建变量后重新构建。Worker 跨域白名单需要包含实际访问的前端来源，多个域名用英文逗号分隔。
- 后台密码登录支持跨域。Passkey 继续使用 Worker 自己的 HTTPS 后台。启用 Turnstile 时把前端域名一并加入允许列表。Worker 注入的自定义 HTML、脚本与第三方主题只适用于 Worker 页面。
- Agent 始终指向 Worker。即使临时不用 Vercel，也可以直接打开 Worker 域名。分离部署只改变页面资源的来源，国内访问速度需要按实际运营商线路测试。

## 验收与弱网行为

1. 打开首页。未登录的单站首页会并行请求配置和匿名节点列表，确认访问策略后才使用预取结果。已登录、私有或需验证的访问保留相应的鉴权流程。
2. 节点列表每次请求超时为 5 秒，失败后按 2、4、8、16、30 秒退避重试，也可以手动刷新。配置读取单次超时为 5 秒，重试失败时显示单独的错误提示。超时时间不代表首屏加载保证。
3. 公开单站的匿名访问仅缓存在线数、离线数和时间，最多展示 5 分钟，标明历史快照。私有、登录、全站验证和聚合模式不使用此快照。首页终端的最近同步时间代表浏览器接收数据的时间，具体节点的上报时间在详情页查看。
4. WebSocket 断开时，前台每 30 秒通过 HTTP 刷新。实时连接正常时，首页按历史数据分桶间隔核对节点列表和延迟走势（默认 6 分钟），详情页每 5 分钟补充一次启动时间和流量等信息。切到后台时暂停自动刷新，返回前台后重新拉取当前数据。用户主动暂停或实时连接到期时需手动恢复。
5. 可在浏览器网络面板检查 `/api/config`、`/api/servers` 与 `/api/ws` 的目标域名。没有节点时显示空状态，接口不可用时显示重试状态。

## 本地验证

使用 Node.js 22 和 npm，在仓库根目录执行以下命令。两种构建会依次重建同一个 dist 目录。

```sh
npm ci
npm run test:all
npm run build:frontend
API_BASE=https://api.example.com npm run build:vercel
```

## 来源

基于 [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor) 和 [wxte 的 Kerf 主题](https://github.com/wxte/monitor-theme-kerf/tree/e0243bf8962d8e1e7230c13d1d54336ebef27179)。原项目 MIT 声明见 [LICENSE](LICENSE)，Kerf 的 MIT 声明及三套字体的 OFL 声明见 [public/fonts](public/fonts)。点阵地图数据来自 Natural Earth。
