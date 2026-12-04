# Haven for Dopame OS

## 原项目

- 地址：<https://github.com/ancsemi/Haven>
- 版本：v4.31.1，提交 `947aef364959e3ebf2e2420cceaa70921e6f0e18`
- 许可证：AGPL-3.0；根目录 `LICENSE` 与 `upstream/LICENSE` 完全一致
- 迁移实现：fork <https://github.com/sxsp/Haven> 的 `dopame` 分支，作为 `upstream/` 子模块固定；每一步改动都导出在 `patches/`

## 改了什么

1. **数据层改用 Bun 内置 SQLite**：`better-sqlite3` 是 V8 原生扩展，Bun 无法加载；换成同步 API 兼容的 `bun:sqlite`，保留 `pragma()`、事务和现有 SQL。数据库文件、上传文件都写应用数据目录（`patches/0001`）。
2. **后端由 Dopame 的 Bun 入口拉起**：`src/server.ts` 设置 `HAVEN_DATA_DIR`、`FORCE_HTTP=true`、`HAVEN_WEB_ROOT` 后动态加载上游 `server.js`；`listen(3000)` 由运行时改写为 AF_UNIX 套接字（`patches/0002`）。
3. **页面和资源随包**：`public/` 通过 `acde.config.jsonc` 的 `public` 进入包内 `web/`，资源路径从 `HAVEN_WEB_ROOT` 读取；Socket.IO 客户端随包提供，避免依赖被内联的 `__dirname`（`patches/0002`）。
4. **样式可用**：Dopame 渲染器不跟进 CSS `@import`，后端把 `style.css` 的导入按原顺序拼成 `/css/haven.css`，四个页面改用它（`patches/0003`）。
5. **纯 JS 加密**：Dopame 的 `crypto.subtle` 只有 `digest`；用 `@noble` 实现 PBKDF2、HKDF、ECDH P-256、ECDSA、AES-GCM，保持私信密文格式不变（`patches/0004`）。
6. **每窗口独立会话**：`haven_token`/`haven_user` 存每窗口的 `sessionStorage`，`localStorage` 只保留最近账号，两个窗口可以同时登录不同账号（`patches/0006`）。
7. **核心控件语义**：频道/私信行可 Tab 聚焦、Enter/Space 进入，创建/加入频道输入与按钮有可读名称（`patches/0005`）。
8. **私信密钥按账号隔离**：IndexedDB 从固定 `keypair` 改为 `pub:<userId>`/`priv:<userId>`，同一应用的两个账号不会互相覆盖（`patches/0007`）。
9. **适配运行时限制**：隐藏语音、屏幕共享、语音录制入口；外链交给 `acde:open`；隐藏更新、DDNS、隧道、FCM、扩展更新等不可用面板；抑制一次性推广弹窗（`patches/0008`）。
10. **Emoji 字体**：默认使用随包的矢量 Twemoji COLR，避免 Linux 位图 emoji 触发运行时 `Unsupported output_color_type` 刷屏（`patches/0009`）。
11. **资料卡与设置弹窗**：资料卡滚动时强制裁剪；资料编辑内容放进卡片内独立滚动层；设置弹窗标题栏/底部补圆角，内容不再突破卡片（`patches/0010`、`0011`、`0014`）。
12. **余烬主题兼容**：关闭三处全屏闪烁动画、隐藏全屏 ember canvas，保留静态火光，登录页恢复 60fps（`patches/0012`、`0013`）。
13. **中文输入法**：组合期间按 Enter 只提交候选词，不发送消息；主输入框、自动补全、消息编辑和私信小窗都加了判断（`patches/0015`）。

## 服务

- 随包带的：无。数据库是进程内 Bun SQLite，上传文件写应用数据目录，不启动额外进程，也不依赖外部数据库。
- 现场安装的：无。不需要 PostgreSQL、MongoDB、Redis、Elasticsearch 或对象存储。

## 核心功能怎么验

准备：

```bash
git clone --recurse-submodules https://github.com/0x00-Migration/app-haven-sxsp.git
cd app-haven-sxsp
bun install --frozen-lockfile
acdev check
acdev build
acdev dev
```

1. **两个账号注册**：启动应用 → Register → 用户名 `admin`（服务器还没有管理员时会成为管理员）→ 进入应用 → 完成服务器设置 → 第二个窗口/标签页注册 `bob`。应该看到两个账号都能进入，互不覆盖。
2. **建服务器和频道**：用 `admin` → 侧栏「创建频道」输入 `general` 并点 + → 记下 8 位频道代码 → 用 `bob` 在「加入频道」输入代码加入。应该看到 `bob` 能进入 `general`。
3. **两个窗口实时聊天、发图片**：两个窗口都进入 `general` → 双方互发文字，对方窗口立即出现 → 一方点回形针上传 PNG，另一方立即看到图片并可打开。重载后消息与图片仍在。
   - Dopame OS：应用是 `multiple: true`，从桌面再启动一次 Haven 开第二个窗口；两个窗口必须连同一个应用后端。
   - 本机快速验证：先停掉 `acdev dev`，再运行直连后端，两个标签页打开 `http://127.0.0.1:3021`：
     ```bash
     cd app-haven-sxsp && env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY HAVEN_DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/acde/apps/haven" FORCE_HTTP=true PORT=3021 HOST=127.0.0.1 bun upstream/server.js
     ```
     不要同时运行 `acdev dev` 和直连后端。
4. **私信对方**：从成员列表点对方 → 资料卡 →「Message」→ 双方互发。应该看到双方明文与 🔒，服务端只存密文；重载后历史仍能解密。

辅助检查：

```bash
acdev console --level error
acdev network --failed
```

私信密文确认（应用运行时也可只读查询）：

```bash
bun -e 'const {Database}=require("bun:sqlite");
const d=new Database(process.env.HOME+"/.local/share/acde/apps/haven/haven.db",{readonly:true});
for(const r of d.query("select id,channel_id,user_id,substr(content,1,80) c from messages order by id desc limit 10").all()) console.log(r);
d.close()'
```

最近私信的 `c` 应以 `{"v":2,"iv":"...","ct":"..."}` 开头。

## 新功能

- **每窗口独立账号**：同一应用的多个窗口可以分别登录不同账号；这是原页面按 origin 共享登录状态时没有的行为。验证：两个窗口分别登录 A/B，互不顶掉。
- **系统浏览器外链**：应用窗口没有地址栏，跨源 `http(s)` 链接通过 `acde:open` 的 `open-link` 打开，应用地址不变。验证：点页脚 GitHub 链接。
- **无 WebRTC 的降级界面**：语音、屏幕共享、语音录制入口隐藏，相关脚本保留以避免引用错误。验证：频道头部和设置里没有语音入口。
- **运行时兼容修复**：余烬主题不再黑屏/掉帧，资料编辑滚动不越界，设置弹窗不突破圆角，IME 回车不提前发送。
- **总管 actions**：可选加分项，计划实现但当前 acdev 版本不支持，见下节。

## 总管

- **总管能操作**：按钮、链接、输入框、下拉框、列表项、对话框使用原生元素或正确的 role，并提供文字、`aria-label` 或关联 `label`；频道、私信等列表项支持键盘 Enter/Space。
- **总管能调用**：计划声明并登记以下 actions：
  - `create_channel`：创建频道并返回频道代码
  - `send_message`：向指定频道发送文本
  - `send_image`：向指定频道发送本地图片
  - `send_direct_message`：向指定用户发送私信
- 当前 acdev 0.1.3 不支持 `actions`，2.0.5 支持 actions 但没有 `dev` 且拒绝 `node:http` 后端；因此尚未写入 `acde.config.jsonc`，也无法用 `acdev action` 验收。等支持 `dev` 与 `actions` 的版本发布后补齐声明和 `acde:actions` 处理函数。

## AI 工具

- omp：终端 AI 编码代理，负责仓库骨架、子模块、迁移实现与验证。
- 工具链：acdev 0.1.3、Bun 1.4.5、Git 2.50。
