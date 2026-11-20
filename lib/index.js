/**
 * dsh-vision-policy — Host half。
 *
 * 只做一件事：往系统提示里注册一段「怎么看图」的纪律，位置紧跟 subagent 工具段。
 *
 * 要解决的问题：本机装了固定视觉子代理 `subagent_vision`，但它**不是**看图的默认
 * 路径。主模型自己声明了 image 输入、`read_image` 直接可用（实测读 3552×240 与
 * 3840×2160 截图都能准确还原文字）。若模型养成「看图就派子代理」的习惯，等于白付
 * 一次子代理冷启动与上下文开销，还多一层信息损耗。
 *
 * 所以提示词把顺序讲明白：
 *   ① 先看自己这条路由能不能读图（能就直接 read_image，不要委派）；
 *   ② 只有「路由读不了图」或「图片极多需要隔离上下文」时才用 subagent_vision。
 *
 * 两个按需求值点（都实测过 API 形状，不是猜的）：
 *   · `PromptSection.text` 支持 `(context: AssembleContext) => string`，每次组装求值
 *     （packages/core/system-prompt/src/index.ts:66）。
 *   · `tools.get(name, scope?)` 返回该作用域可见的工具定义
 *     （packages/core/tools/src/index.ts:239）；先例见
 *     packages/context/file-reference-local/src/index.ts:74。
 * 因此工具被卸载后这段会自动省略，不会留下指向不存在工具的指引。
 *
 * 回滚：删掉 profile patch 里 `dsh-vision-policy` 的 insert 块 + package.json 依赖行，重启。
 */

/** 本段在提示词里的唯一名。 */
const SECTION_NAME = 'dsh-vision-policy'
/** 委派工具名：这段指引只有在它存在时才有意义。 */
const TARGET_TOOL = 'subagent_vision'
/** 读图工具名：用它判断「当前这条路能不能自己看图」。 */
const READ_IMAGE_TOOL = 'read_image'

export const name = 'dsh-vision-policy'
export const inject = []

/**
 * 生成提示词正文。
 * @param {any} toolLookup 工具查找函数（name → 定义或 undefined）
 * @returns {string} 提示词段落；委派工具不存在时返回空串
 */
export function sectionText(toolLookup) {
  // 工具没挂就不写这段，避免指引指向不存在的工具。
  if (toolLookup(TARGET_TOOL) === undefined) return ''
  const canReadImages = toolLookup(READ_IMAGE_TOOL) !== undefined
  const lines = [
    '## Seeing images',
    '',
    'Read images yourself whenever you can. Do not route image reading through a subagent '
    + 'just because one is available: a subagent starts with a fresh context, cannot see this '
    + 'conversation, and has to describe the picture back to you in words — two losses for '
    + 'no gain.',
    '',
    canReadImages
      ? `\`${READ_IMAGE_TOOL}\` is available on this route, so pass the image path straight to it and look at the result.`
      : `\`${READ_IMAGE_TOOL}\` is not available on this route, so you cannot see images directly here.`,
    '',
    `Delegate to \`${TARGET_TOOL}\` only when a route genuinely cannot read images, or when the `
    + 'image work is bulk inspection that would flood this conversation — many screenshots, a '
    + 'long scan, batch reading — where you only want the conclusions back.',
    '',
    `If you do delegate, give \`${TARGET_TOOL}\` absolute file paths: it cannot see images from `
    + 'this conversation, so "look at the image above" will fail.',
  ]
  return lines.join('\n')
}

/**
 * Host 插件入口。
 * @param {any} ctx cordis 上下文
 */
export function apply(ctx) {
  ctx.inject(['systemPrompt', 'tools'], (runtimeCtx) => {
    // 用集中分配的名字取序，而不是硬编码数字：TOOL_SUBAGENT 之后紧跟一段。
    const order = runtimeCtx.systemPrompt.getSectionOrder('TOOL_SUBAGENT') + 1
    runtimeCtx.effect(
      () => runtimeCtx.systemPrompt.section({
        name: SECTION_NAME,
        order,
        text: (context) => sectionText(
          name => runtimeCtx.tools.get(name, context.agent) ?? runtimeCtx.tools.get(name, context.scope),
        ),
      }),
      'dsh-vision-policy: section',
    )
    console.log(`[dsh-vision-policy] section registered; order=${order}`)
  })
}

/** 供离线自测复用。 */
export const __internal = { SECTION_NAME, TARGET_TOOL, READ_IMAGE_TOOL, sectionText }
