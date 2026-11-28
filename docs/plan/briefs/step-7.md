# Step 7 Brief · 收尾

> **新窗口唯一必读文档**（约 2–4 页）。读完本文件 + 按需读下面列的 spec 章节即可开工。
> **禁止整份读** spec / data-formats / test-cases / implementation-plan / coding-runbook。

---

- **步骤名称**：第 7 步 收尾（性能、视频、迁移、可用性、发布）
- **基线 tag**：`step6-rules`
- **目标 tag**：`step7-release`（或按 implementation-plan 第 8 节最终命名，开工前与用户确认）
- **依赖**：第 6 步已完成；4 个验收剧本；规则接口可用；step-5 视觉基线 V-01～V-10 **待人工评审**

## 1. 出口条件（验收用）

1. spec 第 8 节测试清单全部通过（全量回归，无回退）。
2. 性能：50 实例、1 台运行设备、1000 步回放 <1 s；每帧 <16 ms（TC-PERF-001～003）。
3. 视频导出 + 字幕编辑 + 停留时间可用（TC-E2E-003、TC-VIDEO-001～005）。
4. 旧存档迁移：真实旧存档 + 夹具可用；无法转换的步骤标失效不丢数据（TC-CHAR-MIG-001～005）。
5. 可用性/可访问性走查 + README 与部署文档照做可用（TC-ACC-001～003）。
6. 发布说明列出功能、已知边界、规则文件路径；打 `v1.0.0`（或用户指定版本）tag。

## 2. 必读（按需，禁止整份读）

| 文档/章节 | Grep 锚点 | 读多少 | 为什么 |
|---|---|---|---|
| spec 7.6 部署与运行 | `^### 7.6` | 18 行 | 部署步骤 |
| spec 8.1–8.8 测试 | `^## 8\.` | 140 行 | 验收清单 |
| spec 附录 B 需求追踪 | `^## 附录 B` | 12 行 | 总检查 |
| `docs/plan/spec-index.md` | — | 全文（1 页） | 导航 |
| `docs/test/reports/step-6.md` handoff | — | 第 6 节 | 上一步交接 |

**禁止整份读**：`lab-simulator-spec.md`、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`。

## 3. 相关测试用例（只做这些 ID）

- 性能：`TC-PERF-001`～`003`（用 `Grep "TC-PERF"` 抽取）
- 视频：`TC-E2E-003`、`TC-VIDEO-001`～`005`
- 迁移：`TC-CHAR-MIG-001`～`005`
- 可访问性：`TC-ACC-001`～`003`
- 回归：全量 `npm test`、`npm run test:e2e`（第 6 步 234+42 条不得回退）

## 4. 文件边界

| 允许改 | 不许碰（除非先改 spec 并停下来问） |
|---|---|
| `src/**`（性能优化、视频、迁移收尾） | 存档格式结构（`data-formats.md` §2） |
| `docs/**`（README、部署、发布说明） | `docs/spec/**` |
| `tests/**` | 第 6 步已交付的规则引擎语义（E-001～012、匹配、表现） |
| `package.json` 脚本（如需） | 已通过的 234+42 条测试断言（修 bug 除外） |

## 5. 上一步交接（handoff，来自 step-6 报告第 6 节）

**① 完成项（tag `step6-rules`）**

- 规则引擎全链路：E-001～E-012 → D-63 试剂过滤 → 7 种操作匹配 → 11 种表现 → 回放重算 → 时间线规则名。
- 视觉表现接线：store 在 dispatch/recompute/seek 后维护 `effects.ts`。
- 指南定稿 + `docs/rules/example-rules.json` + `tests/fixtures/rules-*.json`。
- 剧本四 e2e（路由注入，`public/rules/rules.json` 保持空）。

**② 测试结果**：typecheck 0；单元 34 文件 234 条；e2e 42 条；build 成功。TC-RULE-001～014、TC-E2E-004 全过。

**③ 冻结/变更的接口**

- `replay(..., ruleSet?)` 第 5 参数可选。
- `CommandResult.visualEffects?`；`TimelineStep.matchedRuleNames`。
- `__labTest` 新增 `colorOf/textOf/deleteStep/restoreStep`。
- **未改**：存档格式、engine 命令/状态机、rules.json 结构。

**④ 已知问题/待裁定（移交第 7 步）**

1. **离心机 `minutes` 参数**与 data-formats §1.6 矛盾——**先问用户**再动。
2. step-5 视觉基线 V-01～V-10 **待用户人工评审**。
3. Vite「public 目录 import」警告（build/e2e 均通过）。
4. 录制字幕/停留时间 = 本步（第 7 步）核心工作。
5. `replay` 每步现跑规则——1000 步性能需实测，必要时优化（缓存/跳过空规则集）。

**⑤ 测试钩子**：`__labTest` 有 `place/addLiquid/toggleSeal/timeline/instances/colorOf/textOf/deleteStep/restoreStep/...`（DEV 注入）。

**不要重复读**：spec 全文、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`、step-1～6 报告。按 `spec-index.md` 锚点按需读；测试 ID 用 `Grep "TC-XXX"` 抽取。

## 6. 交付物

- [ ] 代码 + 测试（第 3 节 ID 全过 + 全量回归不回退）
- [ ] `docs/test/reports/step-7.md`
- [ ] README 重写 + 部署文档
- [ ] 发布说明
- [ ] commit，信息带 `step7`
- [ ] tag（目标 tag 见文首，开工前确认）
- [ ] 报告末尾写一页 handoff（四要素：完成项/测试结果/未完成项/下一步）

## 7. 风险与提示

- **性能**：规则在 replay 内联，1000 步 × N 规则可能变慢；空规则集应走快速路径（`rules.length === 0` 已短路，但匹配循环仍在）。
- **视频**：依赖 canvas 录制 API；字幕来自 `WAIT_NOTE`/`OBSERVE`/用户改过的步骤字幕（data-formats §2.4）。
- **迁移**：旧 `.json` 与 v2 `.lab.json` 都要能导入；无法转换标失效不丢数据。
- **视觉基线**：step-5 重拍的 V-01～V-10 若用户评审不通过，先修视觉再谈发布。
- **不内置真实反应**；规则示例保持「假想」标注。
