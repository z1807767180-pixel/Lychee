# 无轨街市音效来源

制作日期为 2026-12-03。声音素材来自 Kenney 自己上传在 OpenGameArt 的原始资产包。三个下载包随附许可证，创作者为 Kenney，许可为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。可商用与修改，署名为自愿。

## 下载与校验

| 素材包 | 作者发布页 | 原始压缩包 | SHA-256 |
| --- | --- | --- | --- |
| Interface Sounds | [Kenney 上传页](https://opengameart.org/content/interface-sounds) | [下载](https://opengameart.org/sites/default/files/kenney_interfaceSounds.zip) | `f2193d072726d6758a5f7871b2dcc54dcce0d5c35c6f0a62f92549b327c81232` |
| New Platformer Pack | [Kenney 上传页](https://opengameart.org/content/new-platformer-pack) | [下载](https://opengameart.org/sites/default/files/kenney_new-platformer-pack-1.0.zip) | `70593ee0fd676ca6009f5cb5cd0b1e2b9e5b350390323f827c830dbc7a97cfc2` |
| RPG Audio | [Kenney 上传页](https://opengameart.org/content/50-rpg-sound-effects) | [下载](https://opengameart.org/sites/default/files/RPGsounds_Kenney.zip) | `3ae398ad63e293f9c450bda22d5d81c3af69c74df66fc1400f33c012c0bbc231` |

## 游戏资源

[market-sfx.mp3](market-sfx.mp3) 为 44.1 kHz 单声道，20 条音效共 54,587 字节。SHA-256 为 `4b62c9ac44ce1ee2b4d5317501a334d2183d0c9adbb8ba34628fddd045277bcc`。

制作时保留原音起音，对片段裁剪、淡出和调整电平，部分动作叠加两至三个来源，随后串成一个音效文件。相邻片段有 35 毫秒保护静音。收果使用同一条玻璃击音，游戏保留逐颗响与同串六级音阶。

| 游戏事件 | 起点（秒） | 片段长（秒） | 包内原文件 |
| --- | ---: | ---: | --- |
| `fruit` | 0.050000 | 0.057007 | Interface Sounds / `Audio/glass_006.ogg` |
| `switch` | 0.142018 | 0.100998 | RPG Audio / `OGG/cloth1.ogg` |
| `jump` | 0.278027 | 0.151995 | New Platformer Pack / `Sounds/sfx_jump.ogg` |
| `jumpBoost` | 0.465034 | 0.207007 | New Platformer Pack / `Sounds/sfx_jump-high.ogg`、Interface Sounds / `Audio/toggle_001.ogg` |
| `slide` | 0.707052 | 0.213991 | RPG Audio / `OGG/cloth2.ogg`、RPG Audio / `OGG/bookPlace3.ogg` |
| `land` | 0.956054 | 0.132993 | RPG Audio / `OGG/footstep02.ogg` |
| `landBoost` | 1.124059 | 0.152993 | RPG Audio / `OGG/footstep02.ogg`、Interface Sounds / `Audio/switch_003.ogg` |
| `magnet` | 1.312063 | 0.218005 | RPG Audio / `OGG/metalLatch.ogg`、Interface Sounds / `Audio/pluck_002.ogg` |
| `windOff` | 1.565079 | 0.190998 | Interface Sounds / `Audio/minimize_002.ogg` |
| `protectorReady` | 1.791088 | 0.142993 | RPG Audio / `OGG/bookClose.ogg`、Interface Sounds / `Audio/select_004.ogg` |
| `protectorOn` | 1.969093 | 0.206009 | RPG Audio / `OGG/bookPlace1.ogg`、RPG Audio / `OGG/clothBelt.ogg` |
| `protectorOff` | 2.210113 | 0.190000 | RPG Audio / `OGG/cloth3.ogg`、Interface Sounds / `Audio/switch_001.ogg` |
| `shieldUsed` | 2.435125 | 0.230000 | New Platformer Pack / `Sounds/sfx_bump.ogg`、RPG Audio / `OGG/bookClose.ogg`、RPG Audio / `OGG/bookPlace3.ogg` |
| `flight` | 2.700136 | 0.253991 | New Platformer Pack / `Sounds/sfx_throw.ogg`、New Platformer Pack / `Sounds/sfx_jump-high.ogg` |
| `flightDescent` | 2.989138 | 0.217007 | Interface Sounds / `Audio/minimize_004.ogg`、RPG Audio / `OGG/cloth1.ogg` |
| `flightLand` | 3.241156 | 0.213991 | RPG Audio / `OGG/footstep01.ogg`、Interface Sounds / `Audio/close_001.ogg` |
| `shoesOn` | 3.490159 | 0.208005 | RPG Audio / `OGG/beltHandle2.ogg`、Interface Sounds / `Audio/toggle_001.ogg` |
| `shoesOff` | 3.733175 | 0.162993 | RPG Audio / `OGG/clothBelt2.ogg`、Interface Sounds / `Audio/back_003.ogg` |
| `multiplierOn` | 3.931179 | 0.283991 | Interface Sounds / `Audio/confirmation_001.ogg` |
| `multiplierOff` | 4.250181 | 0.207007 | Interface Sounds / `Audio/minimize_007.ogg` |

此文件只对应街市的动作、拾取和装备短声。持续设备底声、来车警音和音乐另有原工程来源。
