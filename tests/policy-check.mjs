/**
 * dsh-vision-policy 离线自测。
 *
 * 覆盖 sectionText 的三种形态：
 *   1. 委派工具不存在 → 空串（不留指向不存在工具的指引）
 *   2. 委派工具在、read_image 也在 → 明确说「直接用 read_image」
 *   3. 委派工具在、read_image 不在 → 明确说「这条路由看不了图」，且仍给出委派条件
 *
 * 跑法：node tests/policy-check.mjs
 */
import { sectionText } from '../lib/index.js'

let failed = 0
let passed = 0
function ok(condition, label, detail) {
  if (condition) {
    passed += 1
    console.log(`  ✓ ${label}`)
  } else {
    failed += 1
    console.log(`  ✗ ${label}${detail === undefined ? '' : ` — ${detail}`}`)
  }
}

console.log('\n[dsh-vision-policy] 离线自测\n')

// 1. 委派工具不在 → 整段省略
const none = sectionText(() => undefined)
ok(none === '', '两个工具都没有时返回空串')
ok(sectionText(name => (name === 'read_image' ? {} : undefined)) === '', '只有 read_image 时也返回空串（没有委派工具就没有这段）')

// 2. 两个工具都在
const both = sectionText(() => ({}))
ok(both.length > 0, '工具齐全时产出正文')
ok(both.includes('Read images yourself'), '正文明确要求自己读图')
ok(both.includes('Do not route image reading through a subagent'), '明确禁止为了看图去委派')
ok(both.includes('`read_image` is available on this route'), '声明 read_image 可用')
ok(both.includes('absolute file paths'), '委派时要求绝对路径')
ok(both.includes('subagent_vision'), '点名委派工具')
ok(!both.includes('not available on this route'), '可用时不说「不可用」')

// 3. 有委派工具、无 read_image
const delegatedOnly = sectionText(name => (name === 'subagent_vision' ? {} : undefined))
ok(delegatedOnly.includes('`read_image` is not available on this route'), '缺 read_image 时明确说这条路看不了图')
ok(delegatedOnly.includes('subagent_vision'), '仍给出委派工具名')
ok(!delegatedOnly.includes('is available on this route, so pass'), '缺 read_image 时不给「直接传路径」的误导')

// 4. 内容不含未替换的模板残留
for (const [label, text] of [['both', both], ['delegatedOnly', delegatedOnly]]) {
  ok(!text.includes('undefined'), `${label} 不含 undefined`)
  ok(!text.includes('${'), `${label} 不含模板残留`)
}

console.log(`\n结果：${passed} 通过 / ${failed} 失败\n`)
process.exit(failed === 0 ? 0 : 1)
