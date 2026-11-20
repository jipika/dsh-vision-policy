# dsh-vision-policy

往系统提示里加一段「怎么看图」的纪律：**模型自己有多模态能力就直接 `read_image`，不要为了看图去调子代理。**

## 为什么需要它

本机装了固定视觉子代理 `subagent_vision`（见 `dsh-vision-model` 的设置页入口）。它有用，但**不是**看图的默认路径 —— 主模型 `company/deepseek-v4.1-flash` 自己声明了 image 输入，`read_image` 直接可用（实测读 3552×240 与 3840×2160 截图都能准确还原文字）。

如果模型养成「看图就先派子代理」的习惯，代价是双重的：子代理从零开始、看不到本对话，还得把图片内容用文字描述回来 —— 白付一次冷启动与上下文开销，还多一层信息损耗。

所以这段提示把顺序讲明白：

1. 先看自己这条路由能不能读图 → 能就直接 `read_image`；
2. 只有「路由读不了图」或「图片极多、需要隔离上下文」时才委派。

## 位置

注册在 `systemPrompt` 里，`order = getSectionOrder('TOOL_SUBAGENT') + 1` —— 紧跟 subagent 工具说明之后，确保模型已经知道有哪些委派工具时才读到这段约束。

## 两个按需求值点

- `PromptSection.text` 支持 `(context: AssembleContext) => string`，每次组装提示词时求值（`packages/core/system-prompt/src/index.ts:66`）。
- `tools.get(name, scope?)` 返回该作用域可见的工具定义（`packages/core/tools/src/index.ts:239`；先例 `packages/context/file-reference-local/src/index.ts:74`）。

因此这段是**自适应**的：

| `subagent_vision` | `read_image` | 输出 |
|---|---|---|
| 不存在 | 任意 | 整段省略（不留指向不存在工具的指引） |
| 存在 | 存在 | 明确说「这条路由能自己读图，直接传路径」 |
| 存在 | 不存在 | 明确说「这条路看不了图」，仍给出委派条件 |

## 自测（不需要 DSH）

```bash
node tests/policy-check.mjs
```

16 项，覆盖上表三种形态、模板残留检查、以及「缺 `read_image` 时不得给出误导性指引」。

## 生效与回滚

- Host 代码改动**需要重启应用**（提示词在启动期装配）。
- 回滚：删掉 profile `cordis.patch.yml` 里 `dsh-vision-policy` 的 insert 块 + `package.json` 依赖行 + 重启。
  本插件不写任何官方文件；删掉后模型行为回到默认（没有这段额外纪律）。
