# 第 6 步 规则接口与文档报告

- **基线 tag**：`step5-content` → **目标 tag**：`step6-rules`
- **执行日期**：2026-11-28 ～ 2026-11-29
- **spec 依据**：3.4 第 6 步、6.6 反应规则、7.2 数据流、7.4 技术点、8.7 规则扩展测试、8.8 剧本四；data-formats §3；D-63、BR-12、BR-17、BR-19、BR-20

## 1. 已完成内容（S6-01～S6-06）

| 任务 | 完成情况 |
|---|---|
| S6-01 事件总线 7 种触发操作 | ✅ `eventsForAction` 覆盖 addLiquid/pour/open/close/loadDevice/startDevice/discard；单测 7 条各发唯一事件并引用动作 id |
| S6-02 加载/校验 E-001～E-012 | ✅ `loadRuleSet` 结构+枚举校验；`validateRuleReagents` 做 D-63 试剂过滤；单条错误只跳过自身（BR-12）；文件失败=空规则集（BR-20） |
| S6-03 匹配与 11 种表现 | ✅ `applyRuleSet`：7 种 operation、reagent/mixture 加入物、target 四数组（现在/曾经）、状态类表现写回 DomainState、纯视觉表现返回给 store |
| S6-04 版本与回放一致 | ✅ `ruleSetVersion` 写入存档；版本不一致提示；`replay` 每步重算规则与 `matchedRuleIds`；撤销/重做/删除中间步一致 |
| S6-05 指南定稿 + 示例 | ✅ `docs/rules/rules-guide.md` 定稿；`docs/rules/example-rules.json` 可运行（单测校验）；`public/rules/rules.json` 保持空 |
| S6-06 扩展测试 + 剧本四 | ✅ TC-RULE-001～014 全过；TC-E2E-004 过；全量回归不回退 |

## 2. 主要代码改动

| 文件 | 改动 |
|---|---|
| `src/domain/rules.ts` | **重写**：E-001～E-012 校验、`validateRuleReagents`（D-63）、`applyRuleSet` 匹配+表现执行、`collectReferencedReagentIds` |
| `src/domain/replay.ts` | 回放循环接入规则（可选 `ruleSet` 参数）；重算 `matchedRuleIds` 写回动作；收集 `visualEffects` |
| `src/domain/commands.ts` | `finish()` 传 preState 给匹配；`CommandResult.visualEffects` |
| `src/domain/types.ts` | `CommandResult.visualEffects` 字段 |
| `src/engine/store.ts` | `rawRuleSet`/`ruleSet` 分离；`revalidateRules`（换存档/自定义试剂后重过滤）；`rebuildVisualEffects`（按 cursor 重建表现）；replay 全部传规则；`TimelineStep.matchedRuleNames` |
| `src/components/Timeline.tsx` | 步骤徽章显示「规则」+ title 命中规则名 |
| `src/styles.css` | `.step-flag.rule` 样式 |
| `src/App.tsx` | `__labTest` 增加 `colorOf/textOf/deleteStep/restoreStep`（e2e 验收钩子） |
| `docs/rules/rules-guide.md` | 定稿：补示例文件路径与「复制即用」说明 |
| `docs/rules/example-rules.json` | **新建**：可运行示例（内容包真实试剂 id，标注假想） |
| `tests/domain/ruleEngine.test.ts` | **新建**：TC-RULE-001～014 主体 |
| `tests/domain/rules.test.ts` | 扩展：D-001～003、E-012、D-63 过滤 |
| `tests/domain/events.test.ts` | 扩展：7 种触发操作事件 |
| `tests/domain/exampleRules.test.ts` | **新建**：示例与夹具可加载 |
| `tests/e2e/rules.spec.ts` | **新建**：TC-E2E-004 剧本四 |
| `tests/fixtures/rules-demo.json`、`rules-invalid.json` | **新建**：测试规则夹具 |

**未碰**：存档格式字段、engine 命令/状态机语义、`content-pack.json`、`docs/spec/**`、step5 已通过的测试断言、离心机 `minutes` 参数（遗留问题，本步未动）。

## 3. 测试结果（出口条件 5）

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | ✅ 0 错误 |
| `npm test` | ✅ 34 文件 / **234 条**（基线 206 → +28，无回退） |
| `npm run test:e2e` | ✅ **42 条**（基线 41 → +1 剧本四，无回退） |
| `npm run build` | ✅ 成功 |

### TC-RULE 覆盖（单元）

| ID | 验证点 | 结果 |
|---|---|---|
| 001 | 条件触发：变红 + matchedRuleIds + 视觉表现 | ✅ |
| 002 | 条件不满足：不触发，与无规则一致 | ✅ |
| 003 | 空规则表：不多出表现和成分 | ✅ |
| 004 | 混合物匹配：mixture 命中、单试剂不命中 | ✅ |
| 005 | 转染两步顺序；颠倒时第二条不触发 | ✅ |
| 006 | noChange + text | ✅ |
| 007 | colorChange 参数与渐变 progress | ✅ |
| 008 | bubbles/mist/precipitate/turbidity | ✅ |
| 009 | volumeChange 正负、超容量停满 | ✅ |
| 010 | addComponent/consumeComponent + 重放一致 | ✅ |
| 011 | 多规则顺序、同类覆盖、两次重放一致 | ✅ |
| 012 | E-006/009/010/011 错误隔离，好规则保留 | ✅ |
| 013 | 文件读取失败 → 空规则集 | ✅ |
| 014 | 版本写入、撤销/重做/删除中间步一致、时间线规则名 | ✅ |

### 剧本四证据（TC-E2E-004）

`tests/e2e/rules.spec.ts`（路由注入 `tests/fixtures/rules-demo.json`，不改 `public/rules/rules.json`）：

1. 放摇瓶 → 加 lb-broth（乙）→ 加 ampicillin（甲）→ `colorOf` 返回 `#d64545`，时间线标注「甲加入含乙的液体」✅
2. 加 water（丙）→ `textOf` 返回「加入蒸馏水」，时间线标注 `demo-water-note`，画面成分仅多 water（noChange）✅
3. 删除「加 lb-broth」步骤 → `colorOf` 为 `null`，时间线不再命中 `demo-a-into-b`（重放推导）✅
4. 恢复该步 → 变色回来 `#d64545`（重放一致）✅

### 模拟规则钩子验证（出口条件 1）

事件→匹配→表现→时间线标注全链路：

- **事件**：`eventsForAction` 7 种操作单测 ✅
- **匹配**：`applyRuleSet` / `finish` / `replay` 三处接入 ✅
- **表现**：状态类写 DomainState；视觉类 `startEffect`（store `rebuildVisualEffects` / dispatch 即时开播）✅
- **时间线**：`matchedRuleIds` 随重放写回；UI 显示规则名 ✅

## 4. 设计要点（对齐 spec）

1. **匹配用执行前状态，表现写执行后状态**：discard 时对象还在可判成分；addLiquid 的 allOf 看「原来有什么」。
2. **表现与结果分离（BR-19）**：8 种纯视觉表现不进存档；volumeChange/addComponent/consumeComponent 写状态但仍受容量约束。
3. **回放重算（spec 7.4）**：`replay` 每步重新匹配并写回 `matchedRuleIds`；视觉表现按当前 cursor 重建（当前步起播，更早限时表现视为已播完，持续型保留）。
4. **D-63 动态校验**：`rawRuleSet` 保留原文；换存档/改自定义试剂 → `revalidateRules` 按「内容包+自定义试剂」过滤。
5. **示例与生产分离**：`public/rules/rules.json` 保持空；示例在 `docs/rules/example-rules.json`；测试规则在 `tests/fixtures/`。

## 5. 未完成项 / 待裁定（Handoff ③）

1. **离心机 `minutes` 参数**与 data-formats §1.6 矛盾——**本步未动**，仍待用户裁定。
2. Vite「public 目录 import」警告仍在（build/e2e 均通过）。
3. 录制字幕/停留时间 = 第 7 步，未动。
4. 规则文件热更新靠刷新页面（spec 6.6 如此设计），未做 WebSocket 自动刷新。
5. **界面编辑规则 / 器材库新建·删除耗材设备**：用户新需求，已记入 `docs/plan/backlog.md`（B-01～B-04），**先改 spec 再做**，建议 v1.1。

## 6. Handoff（四要素）

### ① 完成项（tag `step6-rules`）

- 规则引擎全链路：加载校验 E-001～E-012 → D-63 试剂过滤 → 7 种操作匹配 → 11 种表现 → 回放重算 → 时间线规则名。
- 视觉表现接线：store 在 dispatch/recompute/seek 后维护 `effects.ts` 状态机。
- 指南定稿 + 可运行示例 + 测试夹具。
- 剧本四 e2e（路由注入，不污染真实 rules.json）。
- **tag 后修复（用户验收反馈，不改 tag）**：时间线菜单 fixed 向上弹 + 拦截浏览器右键；回放跳过灰格（已删除）与黄格（已失效）；新需求备忘录 `docs/plan/backlog.md`。

### ② 测试结果

- typecheck 0；单元 34 文件 **234 条**；e2e **42 条**；build 成功。
- TC-RULE-001～014、TC-E2E-004 全过；step5 的 206+41 无回退。
- 时间线 e2e（删除/恢复/回放查看/从这里继续）在菜单与播放修复后仍过。

### ③ 未完成项 / 冻结的接口

**未完成**：见第 5 节（离心机 minutes、字幕视频、backlog B-01～B-04 等）。

**冻结/变更的接口**：
- `replay(actions, upto, index, config, ruleSet?)`——第 5 参数可选，旧调用兼容。
- `CommandResult.visualEffects?: Array<{ uid, spec }>`。
- `TimelineStep.matchedRuleNames: string[]`。
- `LabStore` 私有：`rawRuleSet`、`revalidateRules`、`rebuildVisualEffects`；`loadRulesFromUrl` 语义不变。
- `__labTest` 新增：`colorOf`、`textOf`、`deleteStep`、`restoreStep`。
- **未改**：存档格式字段、engine 命令/状态机、`rules.json` 文件结构（data-formats §3）。

### ④ 下一步（第 7 步候选）

1. 全量回归（含视觉基线 V-01～V-10 人工评审——step-5 遗留）。
2. 性能：50 实例、1000 步回放（replay 现在每步跑规则，需确认不超 1 s）。
3. 视频导出 + 字幕编辑 + 停留时间（TC-E2E-003、TC-VIDEO-*）。
4. 旧存档迁移验证（TC-CHAR-MIG-*）。
5. 可用性走查、README、部署文档。
6. 发布说明、v1.0.0 tag。
7. **待裁定**：离心机 `minutes` 参数。
8. v1.1 候选：`docs/plan/backlog.md` B-01～B-04（先改 spec）。

### 不要重复读

- spec 全文、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`、step-1～5 报告。
- 按 `spec-index.md` 锚点按需读；测试 ID 用 `Grep "TC-XXX"` 抽取。

## 7. 交付物清单

- [x] 代码 + 测试（第 3 节全过 + 全量回归不回退）
- [x] 本报告（含模拟规则钩子验证证据）
- [x] commit（信息带 `step6`）+ tag 后修复 commit
- [x] tag `step6-rules`
- [x] 一页 handoff（第 6 节，含完成项/测试结果/未完成项/下一步）
- [x] `docs/plan/briefs/step-7.md`
