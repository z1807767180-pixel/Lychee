# 荔枝 Lychee

荔枝是给朋友和家人共用的小园。大家用自己的账号登录，在统一首页看自己的约定、进群聊天，和好友私聊、发园中事、互赠荔枝，也可以使用 AI 和个人小工具。

## 使用荔枝

Windows、安卓和手机网页都可以到「荔枝园 → 画里有话」给好友留画、附上提示，也可以到「工具箱 → 一起玩 → 你画我猜」开房玩限时猜画、传画接龙、真假画名。[打开画里有话](https://lychee-link-check.onrender.com/mobile/?drawing=garden) · [打开你画我猜](https://lychee-link-check.onrender.com/mobile/?drawing=games)

手机浏览器 V8.3.0 已上线。在「工具箱 → 一起玩」可以体验《荔枝小画家》。在「荔枝园 → 画里有话」可打开好友原画，作者可以揭晓答案或删除作品。点非游玩页面顶部的小消息图标，可直接在原页底部读回群聊或私聊。Windows 和安卓荔枝应用继续使用 8.2.8。[打开 V8.3.0 手机网页](https://lychee-link-check.onrender.com/mobile/)

8.2.8 可在画室边画边聊、缩放画板，点击好友邀请进房，全员准备后房主开局，离房后回大厅。普通聊天可以放大图片并回到原位置。撤回消息就地显示，发送者还能把刚撤回的文字取回草稿。

8.2.6 支持三个画室边玩边聊、画手三档选题与新计分，普通群聊与私聊可连发并单独重试失败消息。

8.2.4 新增房间内好友邀请。点画室空位或在支持约战的游戏中点「邀请好友」，可搜索自己的好友。对方从私聊确认后即可进入同一个房间。

在「工具箱 → 一起玩」选择 **荔枝酷跑 · Demo 版**。[直接开跑](https://lychee-link-check.onrender.com/mobile/lychee-run/)

| 设备 | 使用入口 | 开发入口 |
| --- | --- | --- |
| Windows 电脑 | 已安装荔枝可在「我 → 设置 → 检查更新」升到 W8.2.8。[首次安装](https://lychee-link-check.onrender.com/windows-update/download.html) | [Windows 工程](source/desktop/) |
| 安卓手机 | 打开「我 → 设置 → 检查安卓更新」升到 A8.2.8，按系统提示确认。[首次安装](https://lychee-link-check.onrender.com/android-update/download.html) | [安卓说明](source/android/FRIENDS.md) |
| 手机及 iPhone 主屏幕网页版 V8.3.0 | 用手机浏览器[打开原网址](https://lychee-link-check.onrender.com/mobile/)，重新打开或刷新即可。 | [网页发布说明](source/mobile-web/README.md) |
| iOS 原生试验版 | 当前源码 7.0.0，历史 6.4.7 有未签名构建。7.0.0 待 Mac 编译和 Apple 真机签名。当前供朋友使用的入口是上一行的网页版。 | [iOS 原生工程](source/ios/) |

## 从 main 接手

第一次换电脑或换 AI，请从 [AGENTS.md](AGENTS.md) 开始；安卓更新密钥的导出和跨机校验见[换电脑接手](docs/换电脑接手.md)。

各端共用的功能、原生工程和发布脚本都在本仓库的 `main`。新功能从这里开始；在新分支修改、验证，再合回 `main`。

- 搭建本地工程、查依赖和测试命令，请读[源码接手说明](source/接手说明.md)。
- 查各端发布证据、尚待实测的项目和下一版发布步骤，请读[项目交接](docs/项目交接.md)。
- 找 Windows 朋友分发 ZIP 或还原历史原件，请读[历史版本索引](history/README.md)。历次归档范围见[归档核对记录](docs/归档核对记录.md)，最初设计见[多端实施方案](docs/多端实施方案.md)。
