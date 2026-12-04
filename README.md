# Haven for Dopame OS

把开源聊天应用 [Haven](https://github.com/ancsemi/Haven) v4.31.1 迁移为 Dopame OS 应用。Haven 的账号、频道、实时文字/图片聊天、私信端到端加密都保留；语音/屏幕共享等运行时无法工作的能力从界面移除。

核心验收已通过：双账号注册、服务器与频道创建、双窗口实时文字+图片聊天、E2E 私信。总管 actions 是可选加分项，当前 acdev 版本无法同时支持 `dev` 和 `actions`，因此尚未实现。

## 原项目与许可证

- 上游：<https://github.com/ancsemi/Haven>
- 版本：v4.31.1（提交 `947aef364959e3ebf2e2420cceaa70921e6f0e18`）
- 迁移分支：<https://github.com/sxsp/Haven> 的 `dopame` 分支，作为 `upstream/` 子模块固定；子模块基线仍来自上游 v4.31.1
- 本仓库：<https://github.com/0x00-Migration/app-haven-sxsp>
- 许可证：AGPL-3.0。根目录 `LICENSE` 与 `upstream/LICENSE` 完全一致，修改记录见 `patches/` 与 fork 的提交历史

## 仓库结构

| 路径 | 作用 |
| --- | --- |
| `acde.config.jsonc` | Dopame 应用清单：`entry: "/"`、后端入口、`public`、`multiple: true`、`caps.open` |
| `upstream/` | Haven v4.31.1 子模块，URL 指向 fork，所有迁移改动都在 fork 的 `dopame` 分支 |
| `patches/` | 从 v4.31.1 到 `dopame` 的补丁，一个补丁一件事 |
| `src/server.ts` | 后端入口：设置数据目录/资源目录后动态加载 `upstream/server.js` |
| `src/crypto/haven-subtle.js` | 纯 JavaScript WebCrypto 兼容层源码（PBKDF2/HKDF/ECDH/ECDSA/AES-GCM） |
| `scripts/build-crypto.mjs` | 把兼容层打包成 `upstream/public/js/haven-subtle.js` |
| `README.md`、`LICENSE`、`.gitignore` | 仓库说明、许可证、忽略 `node_modules/`、`.acde/`、`local_docs/` |
| `.github/workflows/check.yml` | CI：安装 acdev 0.1.3、`bun install`、`acdev check`、`acdev build`，上传 `.acde` |

运行时数据在应用数据目录，默认：

```text
$XDG_DATA_HOME/acde/apps/haven/          # 或 ~/.local/share/acde/apps/haven
├── haven.db                             # SQLite
├── uploads/                             # 图片、语音、贴纸
└── .env                                 # JWT/推送等自动生成的密钥
```

## 运行与构建

需要 Bun 1.4.5 与 acdev 0.1.3（版本固定在 CI 中）。

```bash
git clone --recurse-submodules https://github.com/0x00-Migration/app-haven-sxsp.git
cd app-haven-sxsp
bun install --frozen-lockfile
acdev check
acdev build
acdev dev
```

- `acdev check`：校验 `acde.config.jsonc` 与平台能力
- `acdev build`：生成 `.acde/`；CI 同样上传这个目录
- `acdev dev`：在运行时打开应用窗口（开发态只能开一个窗口）
- 修改 `src/crypto/haven-subtle.js` 后运行 `bun run build:crypto` 重新生成随包脚本

## 迁移实现

1. **数据库**：`better-sqlite3` 换成 Bun 内置 `bun:sqlite`，保留同步 API；`upstream/src/db/sqlite.js` 提供 `pragma()` 等兼容层。数据库是进程内文件，不启动额外服务（`patches/0001`）。
2. **后端与静态资源**：`src/server.ts` 设置 `HAVEN_DATA_DIR`、`FORCE_HTTP=true`、`HAVEN_WEB_ROOT`，再加载上游 `server.js`；`listen(3000)` 被运行时改写为 AF_UNIX 套接字。页面从包内 `web/` 读取，插件/主题目录改到可写的数据目录，Socket.IO 客户端随包提供（`patches/0002`）。
3. **样式**：Dopame 渲染器不跟进 CSS `@import`，后端按原顺序把 `style.css` 的导入拼成 `/css/haven.css`，四个页面改用它（`patches/0003`）。
4. **浏览器加密**：Dopame 的 `crypto.subtle` 只有 `digest`，用 `@noble` 实现 PBKDF2、HKDF、ECDH P-256、ECDSA、AES-GCM，保持密文格式不变；密钥按 `userId` 隔离（`pub:<id>`/`priv:<id>`），同一应用的两个账号不会互相覆盖（`patches/0004`、`patches/0007`）。
5. **窗口会话**：`haven_token`/`haven_user` 存每窗口的 `sessionStorage`，`localStorage` 只保留最近账号；两个窗口可以同时登录不同账号（`patches/0006`）。
6. **可访问性**：频道/私信行支持 Tab 聚焦、Enter/Space 进入，创建/加入频道输入与按钮有可读名称（`patches/0005`）。
7. **平台适配**：隐藏语音/屏幕共享入口与不可用的管理面板，外链走 `acde:open`，抑制一次性推广弹窗；语音脚本仍加载，避免 `VoiceManager` 引用报错（`patches/0008`）。

### 补丁清单

| 补丁 | 内容 |
| --- | --- |
| `0001` | `bun:sqlite` 替换 better-sqlite3 |
| `0002` | 从包内加载页面/资源、数据目录、AF_UNIX、Socket.IO 客户端 |
| `0003` | 内联 CSS `@import` 为 `/css/haven.css` |
| `0004` | 纯 JS WebCrypto 兼容层 |
| `0005` | 频道控件可聚焦、可键盘操作、有名称 |
| `0006` | 每窗口独立会话 |
| `0007` | DM 密钥按用户隔离 |
| `0008` | 隐藏语音/屏幕共享、外链、隐藏不可用面板、弹窗 |
| `0009` | 默认使用矢量 Twemoji，避免位图 emoji 导致运行时日志刷屏 |
| `0010` | 资料卡滚动时强制裁剪 |
| `0011` | 资料编辑弹窗改为卡片内独立滚动层 |
| `0012` | 余烬主题关闭全屏闪烁动画，登录页恢复 60fps |
| `0013` | 隐藏余烬主题的全屏 canvas，避免它盖住页面 |
| `0014` | 设置弹窗标题栏/底部布局圆角 |
| `0015` | 输入法组合期间按 Enter 不发送消息 |

## 测试

### 四条核心验收

1. **双账号注册**
   - 启动应用，注册用户名 `admin`（当前没有管理员时它会成为管理员），完成服务器设置。
   - 开第二个窗口/标签页注册 `bob`；两个账号都能进入应用，互不覆盖。

2. **服务器与频道**
   - `admin` 在侧栏「创建频道」创建 `general`，记下 8 位频道代码。
   - `bob` 在「加入频道」输入代码加入，能看到并进入 `general`。

3. **实时文字与图片**
   - 两个窗口都进入 `general`，互相发送文字，对方窗口立即出现。
   - 点回形针上传 PNG 发送，对方立即看到图片。
   - 重载后消息与图片仍在。

4. **E2E 私信**
   - 从成员列表点对方 → 资料卡 →「Message」，双方互发消息。
   - 双方看到明文与 🔒；服务端数据库只存密文，重载后仍能解密。

两个窗口的测试方式：

- **Dopame OS**：应用声明了 `multiple: true`，从桌面再次启动 Haven 开第二个窗口；两个窗口必须共用同一个应用后端。
- **本机浏览器标签页**（不依赖 Dopame 窗口外壳，适合快速验证）：先停掉 `acdev dev`，再启动直连后端，两个标签页都打开 `http://127.0.0.1:3021`：
  ```bash
  cd /Users/zhong/WORK/app-haven-sxsp && env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY HAVEN_DATA_DIR="$HOME/.local/share/acde/apps/haven" FORCE_HTTP=true PORT=3021 HOST=127.0.0.1 bun upstream/server.js
  ```
  不要同时运行 `acdev dev` 和这个直连后端，避免两个进程写同一个数据库。

### 辅助检查

```bash
acdev webs                 # 当前页面/窗口
acdev console --level error
acdev network --failed
```

私信应为密文，可用下面的查询确认（应用运行时也可只读查询）：

```bash
bun -e 'const {Database}=require("bun:sqlite");
const d=new Database(process.env.HOME+"/.local/share/acde/apps/haven/haven.db",{readonly:true});
for(const r of d.query("select id,channel_id,user_id,substr(content,1,80) c from messages order by id desc limit 10").all()) console.log(r);
d.close()'
```

最近的私信内容应以 `{"v":2,"iv":"...","ct":"..."}` 开头。

## 新功能与平台适配

- **无 WebRTC 的界面**：语音、屏幕共享、语音录制入口全部隐藏；相关脚本保留，避免引用错误。
- **系统浏览器外链**：应用窗口没有地址栏，跨源 `http(s)` 链接通过 `acde:open` 的 `open-link` 交给系统浏览器，应用窗口地址不变。
- **按用户隔离的 E2E 密钥**：两个账号在同一应用里使用各自的密钥槽，不会互相覆盖；登录时可用服务端备份恢复。
- **运行时兼容修复**：余烬主题性能与黑屏、资料卡滚动越界、设置弹窗圆角、中文输入法 Enter 提前发送。
- **可选总管 actions**：尚未实现，见下节。

## 总管

- 页面控件使用原生按钮/输入框或正确的 role，并提供文字、`aria-label` 或关联 `label`；频道、私信等列表项支持键盘操作。
- 总管可调用的 actions 计划覆盖：
  - `create_channel`：创建频道并返回频道代码
  - `send_message`：向指定频道发送文本
  - `send_image`：向指定频道发送本地图片
  - `send_direct_message`：向指定用户发送私信
- 当前 acdev 0.1.3 不支持 `actions`，2.0.5 支持 actions 但没有 `dev` 且拒绝 `node:http` 后端；因此这部分保留为可选项，未写入 `acde.config.jsonc`。

## 服务

- 随包启动：无。SQLite 是进程内 Bun 驱动，上传文件写应用数据目录。
- 需要用户安装：无。不依赖 MongoDB、Elasticsearch、PostgreSQL 或外部对象存储。
- 语音中继、Tunnel、DDNS、FCM、服务器自更新等需要宿主网络/系统权限的面板在界面上隐藏。

## 已知限制

- 没有语音、屏幕共享、语音消息录制（Dopame 运行时没有 WebRTC）。
- Dopame 重载会清空 `sessionStorage`；窗口重载后回退到 `localStorage` 里的最近账号。需要同时保持两个账号时，请在两个窗口里分别登录，不要重载同一窗口。
- E2E 密钥按浏览器 origin 与 `userId` 存储。换客户端/清站点数据后，需要用登录密码从服务端备份恢复。
- 开发态 `acdev dev` 只有一个窗口；双窗口实时聊天用 Dopame OS 多窗口或上面的两个浏览器标签页验证。
- 只支持 SQLite；上游的 PostgreSQL 预览未启用。
- 总管 actions 未实现，等待同时支持 `dev` 与 `actions` 的 acdev 版本。

## CI

`.github/workflows/check.yml` 在 Ubuntu 24.04 上：

1. 递归检出子模块
2. 安装 Bun 1.4.5
3. 按 `SHA256SUMS` 安装 acdev 0.1.3（绕过上游安装器对 `libexec/acde` 的错误假设）
4. `bun install --frozen-lockfile`
5. `acdev check --platform linux`
6. `acdev build`
7. 上传 `.acde/` 作为构建产物

## AI 工具

- omp：终端 AI 编码代理，负责仓库骨架、子模块、迁移实现与验证。
- 工具链：acdev 0.1.3、Bun 1.4.5、Git 2.50。

## 致谢

Haven 由 ancsemi 与贡献者开发，采用 AGPL-3.0。本仓库只做 Dopame OS 适配，上游版权与许可证保持不变。
