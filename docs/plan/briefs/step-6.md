# Step 6 Brief · 规则接口与文档

> **新窗口唯一必读文档**（约 2–4 页）。读完本文件 + 按需读下面列的 spec 章节即可开工。
> **禁止整份读** spec / data-formats / test-cases / implementation-plan / coding-runbook。

---

- **步骤名称**：第 6 步 规则接口与文档（spec 3.4）
- **基线 tag**：`step5-content`
- **目标 tag**：`step6-rules`
- **依赖**：第 5 步已完成；第 3 步定稿的 7 种可触发操作事件；`public/rules/rules.json`（现为空规则集）；`src/domain/rules.ts` 加载骨架（E-001～E-003 已实现）

## 1. 出口条件（验收用）

1. 用一个**仅测试用**的模拟规则验证事件→匹配→表现→时间线标注的钩子全部可用（spec 3.4 第 6 步出口）。
2. `TC-RULE-001～014` 全过（表现 11 种、成分/混合物条件、双规则顺序、加载校验 E-001～E-012、版本与回放一致）。
3. 剧本四 `TC-E2E-004` 通过：变色出现在触发这一步；无变化+提示；**删除前一步后变色消失**（重放一致）。
4. 《反应规则编写指南》定稿 + 示例规则文件可运行（用户照着能独立写一条）。
5. `npm run typecheck`、`npm test`、`npm run test:e2e`、`npm run build` 全过。

## 2. 必读（按需，禁止整份读）

| 文档/章节 | Grep 锚点 | 读多少 | 为什么 |
|---|---|---|---|
| spec 6.6 反应规则 | `^### 6.6` | 80 行 | 规则格式、条件、11 种表现、触发顺序——本步主规范 |
| spec 8.7 规则扩展测试 | `^### 8.7` | 25 行 | TC-RULE 断言口径 |
| spec 7.2 数据流 | `^### 7.2` | 40 行 | 事件→规则→表现 的数据通路 |
| `docs/plan/spec-index.md` | — | 全文（1 页） | 导航 |
| `docs/rules/rules-guide.md` | — | 全文（约 320 行） | 第 0 步初稿，本步定稿为交付物 |

**禁止整份读**：`lab-simulator-spec.md`、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`。

## 3. 相关测试用例（只做这些 ID）

- 规则单元：`TC-RULE-001`～`TC-RULE-014`（用 `Grep "TC-RULE-0"` 从 test-cases.md 抽取，不整读）
- 端到端：`TC-E2E-004`（剧本四：假想规则）
- 回归：全量 `npm test`、`npm run test:e2e`（第 5 步 204+40 条不得回退）

## 4. 文件边界

| 允许改 | 不许碰（除非先改 spec 并停下来问） |
|---|---|
| `src/domain/rules.ts`、`src/domain/events.ts`（匹配/校验/执行） | 存档格式结构（`data-formats.md` §2 字段；`matchedRuleIds` 字段已存在可写入） |
| `src/domain/commands.ts` / `replay.ts` 中**发出事件与写表现**的接线（不改既有命令语义） | `src/engine/**` 的命令、状态机、重放契约语义（表现须按「带生效时刻、回放重算」的既有设计接入，见 spec 7.4） |
| `public/rules/rules.json`（示例/测试规则） | `docs/spec/**` |
| `docs/rules/rules-guide.md`（定稿） | 第 5 步已交付的内容包结构（`public/content/content-pack.json`） |
| `src/canvas/effects.ts` 的消费接线（表现状态机已有 11 种+`validateEffect`） | 已通过的第 5 步测试断言（204+40 条） |
| `src/components/**`（时间线规则标注展示） | — |

## 5. 上一步交接（handoff，来自 step-5 报告第 7 节）

**① 完成项（tag `step5-content`）**

- 内容包 JSON 化：`public/content/content-pack.json` 唯一数据源；启动 fetch→校验→只读错误页；`buildIndexWithLegacy`（缺瓶试剂自动补库存瓶）。
- 界面目录由包派生；canvas 几何读包（`src/data/currentIndex.ts`）。
- 摇床真实尺寸 405×540 px、槽位按包内毫米坐标（230 mm）；e2e/layout.test/基线已同步。
- 试剂编辑器 + 自定义试剂 CRUD；器材库可收起；`config/app.json` 启动接入；保存失败提示；内容包版本不一致提示。
- **退出条件「只改配置」已验证**（TC-E2E-006：路由注入新试剂+新摇瓶，刷新后可用）。

**② 测试结果**：typecheck 0；单元 31 文件 204 条；e2e 40 条；build 成功。基线 V-01～V-10 已重拍（**待您人工评审**，原因见 step-5 报告 5.5）。

**③ 冻结/变更的接口**

- `StorageAdapter.saveCurrent` → 返回 `boolean`（配额提示）。
- `LabStore` 新增 `useIndex`/`useGlobalConfig`/`appendNotice`/自定义试剂 CRUD；构造支持 `defer`。
- 索引统一 `buildIndexWithLegacy`（reagent↔bottle 映射 + 缺瓶补齐）。
- **未改**：存档格式字段、engine 命令/状态机/重放契约、`rules.json` 结构（本步才启用）。

**④ 已知问题/待裁定（移交第 6 步处理或向用户确认）**

1. **离心机 `minutes` 参数**与 data-formats §1.6「只有 rcf、不设时长」不一致——**先问用户**再动。
2. D-49 已生效：库存瓶默认已盖，场景吸液前需开盖（5 个 e2e 已同步）；面板路径不查封口。
3. Vite「public 目录 import」警告（build/e2e 均通过）；如需消除要改构建配置。
4. 录制字幕/停留时间 = 第 7 步，未动。
5. 规则表现接入时**不要**改 PLACE/重放失效语义（第 5 步已按 spec 8.5 冻结：缺条目标失效而非占位实例）。

**⑥ 测试钩子**：`__labTest` 有 `place/addLiquid/toggleSeal/label/loadDevice/startDevice/timeline/instances/...`（DEV 注入），剧本四搭景直接复用。

**不要重复读**：spec 全文、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`、step-1～5 报告。按 `spec-index.md` 锚点按需读；测试 ID 用 `Grep "TC-RULE-0"` 抽取。

## 6. 交付物

- [ ] 代码 + 测试（第 3 节 ID 全过 + 全量回归不回退）
- [ ] `docs/test/reports/step-6.md`（含模拟规则钩子验证证据）
- [ ] commit，信息带 `step6`
- [ ] tag `step6-rules`
- [ ] 报告末尾写一页 handoff（四要素：完成项/测试结果/未完成项/下一步）
- [ ] **按 `TEMPLATE.md` 生成 `docs/plan/briefs/step-7.md`**（用本步 handoff + `spec-index.md` 行号，禁止整份读 spec）

## 7. 风险与提示

- **表现与结果分离（BR-19/spec 7.4）**：表现只影响外观与时间线标注，不参与体积等计算；回放按「该步提交后的播放时间」重算，两次重放必须一致（TC-RULE-011/014）。
- `src/domain/rules.ts` 已有加载/校验骨架（E-001～E-003）与 `loadRuleSetFromUrl`——**先读它再动手**，别重复造轮子；错误码补齐到 E-012（TC-RULE-012）。
- 单条规则错误只跳过自身（BR-12）；整个文件失败=空规则集+提示、实验台可用（BR-20，启动已有 notice 通道）。
- 规则版本写入存档用已有字段 `ruleSetVersion`（存档格式不动）；版本不一致提示参考第 5 步 `useIndex` 的内容包版本提示实现方式。
- 时间线标注用已有 `matchedRuleIds`（存档字段已存在）；删除中间步后表现消失=重放推导，勿把表现状态写死进存档。
- 示例规则文件与测试规则**分开**：`public/rules/rules.json` 保持空/安全，测试规则放测试夹具，避免污染真实站点配置。
- 改动可能触及 `commands.ts`/`replay.ts` 的事件发出点——只加「发事件/写表现」，不改既有命令校验与失效语义（不许碰清单）。
