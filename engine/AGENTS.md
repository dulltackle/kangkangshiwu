# 评分引擎

- 在 `engine/` 维护浏览器和 Node.js 共用的原生 ES 模块。计算依据见[评分标准](../food-scoring-standard.md)，不在引擎里读写页面或存档。
- 在 `test/` 通过公开输入、输出验证行为，使用 Node.js 内置测试工具，算例与边界取自评分标准。
- 在仓库根目录运行 `node --test` 验证全部测试。单项示例为 `node --test test/nutrition.test.mjs`。
