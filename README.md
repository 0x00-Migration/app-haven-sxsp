# Haven for Dopame OS

> 迁移进行中：已完成阶段 1（`bun:sqlite`），`src/` 仍是 acdev 模板；运行时适配从阶段 2 开始。

## 原项目

- 地址：<https://github.com/ancsemi/Haven>
- 版本：v4.31.1（提交 `947aef364959e3ebf2e2420cceaa70921e6f0e18`），以 git 子模块固定在 `upstream/`
- 迁移分支：<https://github.com/sxsp/Haven>（公开 fork）的 `dopame` 分支；`upstream/` 子模块 URL 指向该 fork，基线仍是 `ancsemi/Haven` v4.31.1
- 许可证：AGPL-3.0，根目录 `LICENSE` 与 `upstream/LICENSE` 完全一致
- 技术栈：Node.js 22–26、Express 4.21、Socket.IO 4.8、better-sqlite3 12（默认 SQLite，另有一个未完成的 PostgreSQL 预览）、bcryptjs；前端为原生 JavaScript。私信端到端加密在浏览器里完成：ECDH P-256 → HKDF-SHA256 → AES-256-GCM，私钥用 PBKDF2 包装。

## 改了什么

已完成仓库骨架：

| 项 | 状态 |
| --- | --- |
| `upstream/` 子模块固定到 v4.31.1（fork `sxsp/Haven` 的 `dopame` 分支） | 完成 |
| 根目录 `README.md`、`LICENSE`、`.gitignore`（忽略 `local_docs/`） | 完成 |
| 数据层：`better-sqlite3` → Bun 内置 `bun:sqlite` | 完成（`patches/0001-bun-sqlite.patch`） |
| `src/` 适配层、`acde.config.jsonc` 后端 | 未开始（`src/` 仍是 acdev 模板） |

迁移按“一个补丁一件事”拆分，落地后在本节登记补丁文件名与原因：

1. 后端适配：Haven 的 `server.js` 由 Dopame 的 Bun 后端入口拉起；数据、上传、证书等目录改到应用数据目录；`listen()` 交给运行时改写为 `$ACDE_APP_SOCKETS` 下的 AF_UNIX 套接字。
2. 数据库：继续用 SQLite，驱动从 `better-sqlite3` 换成 Bun 内置 `bun:sqlite`（进程内，无随包服务；数据文件在应用数据目录）。
3. 浏览器加密：Dopame 的 `crypto.subtle` 只提供 `digest`，把 `public/js/auth.js`、`public/js/e2e.js`、`public/js/e2e-group.js` 里的 PBKDF2、ECDH、ECDSA、AES-GCM 换成纯 JavaScript 实现，保持密文格式与密钥流程不变。
4. 页面限制适配：没有 Service Worker、WebRTC、MediaSource；`confirm()`/`prompt()` 换成页面内对话框；去掉语音与屏幕共享入口（不在验收清单内）。
5. 外部链接：应用窗口没有地址栏，在页面内提供“用浏览器打开”的入口。
6. 打包清单：按 `backend.files` 带上运行时按目录读取的资源（迁移脚本、静态资源、模板等）。

## 服务

- 随包带的：PostgreSQL（计划）。由 JS 后端作为子进程启动，仅通过 `$ACDE_APP_SOCKETS` 下的 AF_UNIX 套接字通信；版本在对应补丁中固定，数据写在应用数据目录。当前 upstream 默认仍是 SQLite，尚未接入。
- 现场安装的：无。不依赖 MongoDB、Elasticsearch 等需使用者自行安装的服务。

## 核心功能怎么验

迁移完成后按以下步骤逐条验收：

1. 两个账号注册：启动应用 → 用用户名 A 注册并进入 → 退出登录 → 用用户名 B 注册并进入。两个账号都能正常登录，互不覆盖。
2. 建服务器和频道：A 创建服务器并取得邀请码 → B 用邀请码加入 → A 创建文字频道 → B 能看到该服务器与频道并进入。
3. 两个窗口实时聊天、发图片：同一应用开两个窗口分别登录 A、B，进入同一频道 → A 发文本，B 窗口即时出现 → A 发图片，B 看到图片并可打开原图。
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
