# Haven for Dopame OS

> 迁移进行中：阶段 8 完成，语音/屏幕共享入口已隐藏，外链走系统浏览器，一次性弹窗与不可用的管理面板已处理；总管 actions 尚未开始。

## 原项目

- 地址：<https://github.com/ancsemi/Haven>
- 版本：v4.31.1（提交 `947aef364959e3ebf2e2420cceaa70921e6f0e18`），以 git 子模块固定在 `upstream/`
- 迁移分支：<https://github.com/sxsp/Haven>（公开 fork）的 `dopame` 分支；`upstream/` 子模块 URL 指向该 fork，基线仍是 `ancsemi/Haven` v4.31.1
- 许可证：AGPL-3.0，根目录 `LICENSE` 与 `upstream/LICENSE` 完全一致
- 技术栈：Node.js 22–26、Express 4.21、Socket.IO 4.8、better-sqlite3 12（默认 SQLite，另有一个未完成的 PostgreSQL 预览）、bcryptjs；前端为原生 JavaScript。私信端到端加密在浏览器里完成：ECDH P-256 → HKDF-SHA256 → AES-256-GCM，私钥用 PBKDF2 包装。

## 改了什么

迁移进度：

| 项 | 状态 |
| --- | --- |
| `upstream/` 子模块固定到 v4.31.1（fork `sxsp/Haven` 的 `dopame` 分支） | 完成 |
| 根目录 `README.md`、`LICENSE`、`.gitignore`（忽略 `local_docs/`） | 完成 |
| 数据层：`better-sqlite3` → Bun 内置 `bun:sqlite` | 完成（`patches/0001-bun-sqlite*`） |
| 后端适配：`entry: "/"`、`src/server.ts`、数据目录、AF_UNIX 监听 | 完成（`patches/0002-dopame-load-pages-and-assets-*`） |
| 静态资源：`public` 进 `web/`、`HAVEN_WEB_ROOT`、自带 Socket.IO 客户端 | 完成（同上） |
| 浏览器加密：纯 JS `crypto.subtle` 兼容层（PBKDF2/HKDF/ECDH/ECDSA/AES-GCM） | 完成（`patches/0004-*`） |
| 核心控件语义：频道行可聚焦/回车、创建与加入输入有名字 | 完成（`patches/0005-*`） |
| 每窗口会话：token/user 存 sessionStorage，localStorage 只留最近账号 | 完成（`patches/0006-*`） |
| 图片：上传到应用数据目录、消息引用 `/uploads/…`、双账号可见 | 完成（无代码补丁，复用上游上传链路） |
| 私信 E2E：按 `userId` 隔离 IndexedDB 密钥，双账号互发、服务端仅存密文 | 完成（`patches/0007-*`） |
| 平台限制：隐藏语音/屏幕共享、外链系统浏览器、隐藏更新/DDNS/隧道/FCM/扩展面板、抑制一次性弹窗 | 完成（`patches/0008-*`） |
| 总管 actions | 未开始 |

迁移按“一个补丁一件事”拆分，落地后在本节登记补丁文件名与原因：

1. 后端适配：Haven 的 `server.js` 由 Dopame 的 Bun 后端入口拉起；`HAVEN_DATA_DIR` 指到应用数据目录；资源改从 `HAVEN_WEB_ROOT`（包内 `web/`）读取；`listen()` 交给运行时改写为 `$ACDE_APP_SOCKETS` 下的 AF_UNIX 套接字。已完成（`patches/0002`）。
2. 数据库：继续用 SQLite，驱动从 `better-sqlite3` 换成 Bun 内置 `bun:sqlite`（进程内，无随包服务；数据文件在应用数据目录）。已完成（`patches/0001`）。
3. 浏览器加密：Dopame 的 `crypto.subtle` 只提供 `digest`，把 `public/js/auth.js`、`public/js/e2e.js`、`public/js/e2e-group.js` 里的 PBKDF2、ECDH、ECDSA、AES-GCM 换成纯 JavaScript 实现，保持密文格式与密钥流程不变。已完成（`patches/0004`；兼容层随包为 `public/js/haven-subtle.js`，源码 `src/crypto/haven-subtle.js`）。Dopame 导航会清空 sessionStorage，登录页把一次性包装密钥暂存到 localStorage，应用页读取后立即删除。IndexedDB 的密钥按 `userId` 分槽（`pub:<id>`/`priv:<id>`），同一应用的两个账号不会互相覆盖。
4. 页面限制适配：没有 Service Worker、WebRTC、MediaSource；`confirm()`/`prompt()` 换成页面内对话框；隐藏语音与屏幕共享入口（不在验收清单内）。已完成（`patches/0008`；脚本保留以免 `VoiceManager` 引用报错，只隐藏入口）。「余烬」主题关闭三处全屏闪烁动画并隐藏全屏 ember canvas（运行时会把 canvas 画到页面之上，导致全黑），保留静态火光，登录页恢复 60fps（`patches/0012`）。中文/日文输入法组合期间按 Enter 只提交候选词，不会提前发送消息（`patches/0015`）。设置弹窗的粘性标题栏与底部布局加上圆角，内容不再突破卡片圆角（`patches/0014`）。资料编辑弹窗改为卡片内独立滚动层（`patches/0011`；此前 `patches/0010` 的 `contain: paint` 作为兜底），内容不会画到卡片外。默认 emoji 字体改为随包的 Twemoji COLR，避免 Linux 位图 emoji 字体触发运行时 `Unsupported output_color_type` 刷屏（`patches/0009`）。
5. 外部链接：应用窗口没有地址栏，页面内 `http(s)` 外链交给 `acde:open` 的 `open-link`，不改变应用窗口地址。已完成（`patches/0008`）。
6. 打包清单：静态资源走 `public` 配置进 `web/`；插件/主题目录改到可写的数据目录；Socket.IO 客户端随包（`public/js/socket.io.min.js`）。已完成（`patches/0002`）。
7. 样式：Dopame 渲染器不跟进 `@import`，后端把 `style.css` 的导入按原顺序内联到 `/css/haven.css`，页面改用它。已完成（`patches/0003`）。

## 服务

- 随包带的：无。数据库是进程内 SQLite（Bun 内置驱动），上传文件写在应用数据目录，不启动额外进程。
- 现场安装的：无。不依赖 MongoDB、Elasticsearch 等需使用者自行安装的服务。

## 核心功能怎么验

登录页与静态资源已可在 Dopame 运行时打开；下列核心功能的验收在相应阶段完成后逐条执行。

1. 两个账号注册：启动应用 → 用用户名 A 注册并进入 → 退出登录 → 用用户名 B 注册并进入。两个账号都能正常登录，互不覆盖。
2. 建服务器和频道：用用户名 `admin` 注册管理员 → 首次设置向导里确认服务器名（默认 Haven）→ 侧栏「创建频道」输入名称并点 + → 取得频道代码；另一个账号登录后在「加入频道」输入代码加入，能看到并进入该频道。
3. 两个窗口实时聊天、发图片：同一应用开两个窗口分别登录 A、B（每窗口独立会话），进入同一频道 → A 发文本，B 窗口即时出现 → A 发图片，B 看到图片并可打开原图。Dopame 重载窗口会清空 sessionStorage，重载后回退到 localStorage 里的最近账号。
4. 私信对方：A 从成员列表给 B 发私信 → B 即时收到并回复 → 双方消息在服务端存储中为密文（端到端加密），重启应用后仍能解密阅读。

## 新功能

- 总管可调用的 actions（计划，尚未实现）：在 `acde.config.jsonc` 声明并由页面用 `acde:actions` 登记处理函数，至少覆盖三条核心功能：
  - `create_server`：创建一个服务器并返回邀请码。
  - `send_message`：向指定频道发送一条文本消息。
  - `send_image`：向指定频道发送一张本地图片。
  - `send_direct_message`：给指定用户发送一条私信。
- 无其它新增功能。

## 总管

- 总管能操作（计划）：迁移时保证按钮、链接、输入框、下拉框、列表项、对话框都使用原生元素或有正确的 role，并带可读的文字、`aria-label` 或关联 `label`；加载中、出错、完成等状态用文字呈现。
- 总管能调用（计划）：即上一节的 actions；声明写入 `acde.config.jsonc` 的 `actions`，页面用 `acde:actions` 的 `actions.handle(name, handler)` 登记。

## AI 工具

- omp：终端 AI 编码代理，负责仓库骨架、子模块、文档和后续迁移实现。
- 配套工具链：acdev 0.1.3、Bun 1.4.5、Git 2.50。
