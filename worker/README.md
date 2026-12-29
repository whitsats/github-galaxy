# GitHub 登录服务

这个 Worker 只查询公开数据。它使用独立的 [GitHub OAuth App](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)，不申请额外 scope，拒绝曾经授予过额外 scope 的令牌。遇到 `unexpected_scope` 时可撤销旧授权再登录。GitHub 令牌只在 Worker 内解密使用，无需数据库。

## 本地开发

在 `worker/` 下使用 Node 22.18 或更新版本。

```sh
npm ci
npm run check
npm test
npm run deploy -- --dry-run
```

1. 本地 OAuth App 的 Homepage URL 填 `http://localhost:5173/`，Authorization callback URL 填 `http://localhost:8787/callback`。正式站请单独注册一个应用。
2. 在本地 `worker/.dev.vars` 中设置 `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET` 和 `SESSION_KEY`，每行 `变量名=值`。用 `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` 在本地生成独立会话密钥。请勿提交或写入前端变量。
3. 运行 `npm run dev`，从浏览器访问 `http://localhost:8787/login?app=http%3A%2F%2Flocalhost%3A5173%2F`。也可将本地 `PUBLIC_APP_URL` 设为 `http://localhost:5173/`，再访问 `/login`。请保持 localhost 主机名一致，浏览器须接受 localhost 上的 Secure Cookie。

## 正式站配置

在 `wrangler.jsonc` 中设置唯一的 `PUBLIC_APP_URL`，默认为 `https://whitsats.github.io/github-galaxy/`。确保它直接打开应用，没有二次重定向。OAuth 回调填 `https://<Worker 域名>/callback`。用 Cloudflare 控制台或 `npx wrangler secret put 变量名` 为 Worker 分别配置上述三项密钥，开发环境和正式环境请使用不同密钥。确认登录地址、回调和密钥后可用 `npm run deploy` 发布。仅供开发的远程 Worker 可设置 `ALLOW_LOCALHOST=1` 允许上面的 localhost 地址。正式站不需要此设置。

## 调用约定

- 浏览器同页跳转到 `GET /login`。10 分钟有效的 HttpOnly 状态 Cookie 用于校验 GitHub 回调与 PKCE。成功后返回精确的前端地址并附加 `#session=…`，失败附加 `#auth_error=invalid_state|access_denied|exchange_failed|unexpected_scope`。请立刻用 `history.replaceState` 清除片段，会话仅存于页面内存。
- `GET /me` 返回 `{login, avatar_url}`。它和 `GET /universe` 都需要 `Authorization: Bearer <session>` 和匹配签发地址的浏览器 Origin。跨域时无需发送 Cookie。会话以 AES-GCM 密封，有效期 30 分钟。退出时清除内存即可，丢失的会话在过期前仍可使用。更换 `SESSION_KEY` 会使已有会话全部失效。
- `GET /universe?login=USER` 返回 `data.user.repositories` 和 `data.rateLimit`，按创建时间倒序，每页至多 100 个本人拥有的公开仓库，语言按字节数取前 25 种。以 `cursor` 传入 URL 编码后的 `pageInfo.endCursor` 续页。
- `history=1` 每页至多 30 个仓库，每个仓库取最近创建的版本、Issue、PR 和里程碑各 5 条，另取默认分支最近 10 条提交。`repo=NAME` 可以单独读取一个仓库，返回相同的列表结构，不与 `cursor` 同用。
- API 错误为 `{ error, message }`。401 时重新登录，429 时稍后重试。按来源 IP 分别限制登录和回调合计每分钟 20 次、API 每分钟 60 次。[Cloudflare 限流](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)按边缘位置计数。
