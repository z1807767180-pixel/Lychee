# 荔枝本地主机使用的 Rapfi

本版运行物从作者的官方源码编译。引擎以自由五子棋规则在独立 Web Worker 中运行，使用普通单线程 WebAssembly 和经典权重。源码包包含构建引擎涉及的 C++、Emscripten 前导代码、第三方依赖、原始配置、经典权重和构建脚本。源码与实际运行件随同分发。

| 内容 | 固定输入或出处 |
| --- | --- |
| Rapfi 0.42.01 | [449d88373b0be811a80642687bb956dfbf4a9347](https://github.com/dhbloo/rapfi/tree/449d88373b0be811a80642687bb956dfbf4a9347) |
| 经典权重 model210901.bin 与配置 | [1456b11147b409a0f50c1eb3dae757fbdc8d0b9f](https://github.com/dhbloo/rapfi-networks/tree/1456b11147b409a0f50c1eb3dae757fbdc8d0b9f) |
| Emscripten 3.1.64 | [emsdk 3.1.64](https://github.com/emscripten-core/emsdk/tree/0b3bcbc3b005cbb811d48e497eabcc6846d43001) |
| 本版使用的构建工具 | CMake 3.31.6，Ninja，Python 3 |

引擎 C++ 保持上游原文。构建脚本从上游配置保留经典评估，去掉 NNUE 配置和权重预加载；关闭多线程、SIMD 与命令模块。浏览器启动文件通过同域路径定位引擎和数据。在浏览器中执行 ABOUT 会报告 0.42.01、clang++ 19.0.0、Wasm SINGLE_THREAD。

## 重建

取得本目录的 rapfi-source.zip 与 rebuild.py，在激活 Emscripten 3.1.64 的环境内运行。将 CMake 与 Ninja 加入该进程的 PATH。

```sh
python rebuild.py ./rapfi-source ./rapfi-build ./rapfi-output
```

脚本会展开源码、选定经典配置、构建并复制 rapfi-single.js、rapfi-single.wasm 和 rapfi.data。运行件的原始 CMake 输出数据名为 rapfi-single.data，分发时统一命名为 rapfi.data。运行通信适配器在相邻的 runtime/engine-worker.js 中，提供未压缩源码。工具链来源见上表。

| 文件 | 字节数 | SHA-256 |
| --- | ---: | --- |
| rapfi-single.js | 41530 | 2489c19aa7d1c00a4a01f32c9d16c24cbeeb4061939a0871b2941b2a4440e1be |
| rapfi-single.wasm | 1108995 | b938facc27c4260d8f00684b750bdabb6b5237e7c518ed67f0757e63d94cdffd |
| rapfi.data | 28935 | 2196bbeeed1110883aaf4a3b67dd5b7b027900ff81dbe99b8ff61a616778168f |

五档使用引擎内置 strength 0、25、55、80、100，同时分别设置搜索深度、结点和每步时间预算。实际用时随局面与设备变化。标准档尚无真人业余水平的标定。
