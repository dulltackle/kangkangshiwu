# 康康食屋

从厨房的任务板开始，和星星一起为午餐做选择。关卡、星级和草稿保存在当前浏览器、当前站点的 IndexedDB 中。

## 运行

在仓库根目录执行以下命令，用浏览器打开 [本机厨房](http://127.0.0.1:8765/)。

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

网页直接加载原生 ES 模块，无需构建。静态部署时保留 `index.html`、`assets/`、`ui/`、`engine/` 和 `examples/` 的相对路径，确保服务器将 `.mjs` 作为 JavaScript 返回。

## 验证

- 在仓库根目录执行 `node --test`，运行评分引擎测试。
- 保持本机服务运行，在已有 Playwright 和 Chrome 的环境中执行 `node browser/run.cjs`。脚本以全新浏览器上下文分别走桌面鼠标和 Pixel 7 触控仿真，按章节编号从厨房开始。可加末章编号，如 `node browser/run.cjs 1` 仅跑第一章。设置 `BASE_URL` 可更换服务地址，设置 `SHOTS` 可保留截图。

若使用已全局安装的 Playwright CLI 所带的 Playwright，运行示例如下。

```sh
NODE_PATH="$(npm root -g)/@playwright/cli/node_modules" SHOTS=/tmp/kitchen-shots node browser/run.cjs
```

触控仿真无法验证手机真机表现。自动操作耗时也不能代替玩家阅读、思考和复盘所需时间。玩法和逐关核对依据见[设计文档](docs/game-design.md)。

[首版验收记录](docs/validation.md)列出 40 关的错答、纠正和星级，提供全部浏览器专项检查命令、截图与录音索引及未覆盖范围。
