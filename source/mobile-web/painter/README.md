# 荔枝小画家

从「工具箱 → 一起玩 → 荔枝小画家」进入。账号沿用荔枝登录。固定首案《夜市的亮光》之后抽共享案库，也可随时换案。已交的最终原图可以从画室的「我的画册」找回。手机双指缩放和拖动，滚轮缩放后可用「拖动画纸」移动，点「回全图」复位。

## 部署入口

手机网页和 Android A8.3.0 通过原手机入口运行小画家，Windows W8.3.0 随安装件带上小画家资源。各端使用同源 `/api/v8/painter`。案卷、真身图和 Python 判画文件随服务安装，真身图请求须有账号局的揭晓记录。内置案像素判画可离线完成，不调用供应商。Render 在现有 `build.py` 步骤安装固定的 Python 运行依赖到生成目录，现有 `start.mjs` 将该目录交给判画进程。直接在本机启动服务时，可在测试环境按本目录 [requirements.txt](requirements.txt) 配置 Python 3.10+；Windows 默认取 `python`，其他系统取 `python3`。需要时用 `LYCHEE_PAINTER_PYTHON` 指定解释器路径。

自动补案复用已开通的 `LYCHEE_ENABLE_PROVIDER_CALLS`、`LYCHEE_ENABLE_DIET_VISION`、现有 DeepSeek/方舟凭据、图像模型与当前账号生图额度。消耗由原生图账本处理，成功保存一张真身图计触发账号的一次生图，不把公开案图写进账号生图相册。多个玩家同时符合补案条件时只领取一份工作；设计、图稿和审稿通过后才加入所有玩家可抽的成品库。中断后保留已完成步骤，故障冷却后由后续活动续办。缺外部能力时内置案可玩，已开启的 AI 案若无法核对会保留画稿并允许重试或主动换案。

可选参数如下。

| 参数 | 用途 |
| --- | --- |
| `LYCHEE_ENABLE_PAINTER_GENERATION=0` | 关闭小画家外部出案及 AI 判画，保留内置案。 |
| `LYCHEE_PAINTER_VISION_MODEL` | 仅小画家覆盖视觉模型，空时继承 `LYCHEE_DIET_VISION_MODEL`，仍为空则为 `deepseek-flash`。与饮食识图同样选择 DeepSeek 或方舟图文端。 |
| `LYCHEE_PAINTER_TEXT_MODEL` | DeepSeek 定案的可选模型覆盖。 |
| `LYCHEE_PAINTER_GENERATION_DAILY_LIMIT` | 额外限制全站北京时间当日领取的出案任务次数，含中断续办。每次领取最多请求一张图。 |
| `LYCHEE_PAINTER_VISION_DAILY_LIMIT` | 额外限制全站北京时间当日 AI 判画请求数。内置案与编辑审图不计入。 |

若未设全站覆盖，继续沿用现有已授权的账号生图与服务策略。内置案画稿只在荔枝服务中核对。AI 案在交画时向当案配置的识图服务上传完整画稿，不附带账号信息。

接口格式参照 [DeepSeek 图像输入](https://api-docs.deepseek.com/guides/vision/)、[火山方舟图像生成](https://docs.volcengine.com/docs/ark/image-generation-api?lang=zh) 和 [火山方舟图像理解](https://docs.volcengine.com/docs/ark/image-understanding?lang=zh)。

## 隔离验收

- `node --test source/test/painter.test.mjs`。真实像素判画、注册账号的 SQLite 和 Turso 协议夹具、库图权限、画册原图、扣费去重和失败续办均在本机验证。AI 适配器请求由隔离供应商夹具接收，未用生产账号或付费调用。默认 DeepSeek 与可指定的方舟模型入口受上述配置控制。
- `python source/mobile-web/build.py <新目录>/www` 后运行 `node source/test/painter-browser.mjs <新目录>/www <证据目录>`。可以给 `LYCHEE_TEST_BROWSER` 指定 Chromium。该验收从工具箱点入口，使用浏览器真实触摸和滚轮事件。它不覆盖 iPhone 真机、原生 Android 或 Windows 版本，而原 Android 壳的网页入口隔离有浏览器模拟检查。
- `node source/test/painter-install.mjs <构建父目录> <已知的仅代码启动基线> <回执文件>`。使用六份只读启动模块（SHA-256 必须匹配安装器保留的版本），从真实手机服务安装器生成的目录启动，验证新游戏入口、静态真身隔离和声音格式。
- 首案目标原图和入口图标来自已选的流程审图，旧四案真身图来自同项目的旧办案桌。固定角色的图标从已留下的项目插画和参考稿中裁切，角色与图标固定绑定。公开包仅放图标、底纹和音效。音效采用已选 Mapex 片段，完整原作者、许可和剪辑写在 [声音来源](painter-assets/sound-credits.txt)。
