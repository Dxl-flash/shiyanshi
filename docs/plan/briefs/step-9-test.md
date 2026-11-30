# Step 9 Brief · 测试阶段（窗口 9）

> **新窗口唯一必读文档**（约 2–4 页）。本窗口属于六阶段的「测试」，不是编码。
> **禁止整份读** spec / data-formats / test-cases / implementation-plan / coding-runbook。
> 用 `spec-index.md` 锚点定位；测试用例用 `Grep "TC-XXX"` 按 ID 抽取。

---

- **步骤名称**：测试阶段全量执行与缺陷修复（runbook 窗口 9）
- **基线 tag**：`v1.0.0-rc`（或验收后的 rc2；工作区应干净）
- **目标 tag**：`v1.0.0-test`
- **依赖**：窗口 8 验收结论「可以进入测试阶段」（`docs/test/reports/coding-acceptance.md`）

## 1. 出口条件（验收用）

1. 按 `docs/test/test-plan.md` 执行全部用例，产出 **`docs/test/reports/test-report.md`**：通过率、失败项（S1/S2/S3/S4 分级）、证据、未解决问题。
2. **S1（阻断）/ S2（严重）缺陷全部修复并回归通过**；S3/S4 记录并排期（可进 backlog）。
3. 全量回归：`npm run typecheck`、`npm test`、`npm run test:e2e`、`npm run build` 全绿（基线参考：0 错 / 249 / 50 / 成功，只增不减）。
4. 打 tag **`v1.0.0-test`**；工作区干净。
5. 按 TEMPLATE 生成 `docs/plan/briefs/step-10-deploy.md`（窗口 10 运行阶段用）。

## 2. 必读（按需，禁止整份读）

| 文档/章节 | Grep 锚点 / 读法 | 读多少 | 为什么 |
|---|---|---|---|
| `docs/test/test-plan.md` | — | 全文（209 行） | 分层、进入/退出、缺陷分级、报告模板 |
| `docs/test/test-cases.md` | `Grep "TC-"` 按 ID | 局部 | 用例预期与追踪；**禁止整读** |
| `docs/test/reports/coding-acceptance.md` | — | 全文 | 验收结论、已知问题、一般项 |
| spec 第 8 节 | `^## 8\.` | 140 行 | 测试清单总口径（8.1–8.8） |
| `docs/test/reports/step-1.md`～`step-7.md` | 各「结论」+ Handoff | 局部 | 各步自证与已知问题 |
| spec-index.md | — | 全文 1 页 | 导航 |
| `docs/design/data-formats.md` §5 | `^## 5\.` | 20 行 | 夹具清单 |

**禁止整份读**：`lab-simulator-spec.md`、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`。

## 3. 相关测试用例（按 test-plan 分组，Grep 抽取执行）

- 单元/属性：`TC-UNIT-*`、`TC-PROP-*`（A1–A8、B1）
- 接口：`TC-API-CP/CMD/STORE/CUSTOM/REPLAY-*`（B2–B6）
- 规则：`TC-RULE-001～014`（B7）
- 交互/渲染/视觉：`TC-INT-*`、`TC-RENDER-*`、`TC-VIS-001～010`（B8–B10）
- 端到端/视频/性能/可访问性：`TC-E2E-*`、`TC-VIDEO-*`、`TC-PERF-001～003`、`TC-ACC-*`（B11–B14）
- 特征与迁移：`TC-CHAR-001～025`、`TC-CHAR-MIG-001～005`（C1、C2）
- 剧本：spec 8.8 四个剧本（对应 TC-E2E-001/003/004/006 等）

> 自动化已覆盖大部分；test-report 需区分「自动化通过」与「手工执行」，手工项按 test-plan §11 记录。

## 4. 文件边界

| 允许改 | 不许碰（除非先改 spec） |
|---|---|
| `tests/**`（补用例、修断言） | `docs/spec/**` |
| `src/**` 的 S1/S2 缺陷修复（最小改动） | 存档格式、命令/状态机契约 |
| `docs/test/reports/test-report.md`（主产出） | 已通过测试的断言（不得为变绿而删改） |
| `docs/plan/backlog.md`（S3/S4 排期） | 规则结构、E-001～012 语义 |

- 发现 spec 矛盾：**先停下来问用户**，不要自己猜。
- 修 S1/S2 前说明原因；修复后全量回归。

## 5. 上一步交接（handoff，来自 coding-acceptance）

**① 完成项**：窗口 8 独立验收结论 **可以进入测试阶段**；四条命令全过（0 / 249 / 50 / build ✅）；八项检查全过；tag 齐全（`v1.0.0-rc` 等 10 个）。

**② 冻结/变更的接口**：未改任何代码与 spec；存档 formatVersion=2、引擎命令、rules.json 结构、E-001～012 均为冻结契约。

**③ 已知问题（验收 G-1～G-3 + step-7 handoff ④，测试时按一般处理，勿当阻断）**

1. `implementation-plan.md` 头部进度、`docs/README.md` 业务设计行过期（可顺手勘误）。
2. Vite「public 目录 import」警告（build/e2e 通过）。
3. `config/app.json` 的 `recording.holdSec` 未接录制弹窗（UI 默认 2 s）。
4. PERF-001 自动化采样 5 s（规格 60 s）；60 s 内存未自动化。
5. 基线 PNG（V-06/V-10）e2e 可能重拍；像素差≠回归，人工扫图时对照 step-4/5/7 报告。
6. backlog B-01～B-05 为 v1.1 候选，不属本轮。

**④ 测试钩子**：`__labTest`（DEV）含 place/addLiquid/timeline/setCaption/exportJson/importJson/saveReagent/colorOf/textOf/deleteStep/restoreStep 等。

**不要重复读**：spec 全文、五份大文档全文、step-1～7 报告全文、coding-acceptance 已引用过的章节。

## 6. 交付物

- [ ] `docs/test/reports/test-report.md`（通过率 / 失败项分级 / 证据 / 未解决问题）
- [ ] S1/S2 全部修复并回归；S3/S4 记录排期
- [ ] 四条命令全绿（结果写进报告）
- [ ] commit（信息带 `step9` 或 `test`）
- [ ] tag **`v1.0.0-test`**
- [ ] **按 TEMPLATE 生成 `docs/plan/briefs/step-10-deploy.md`**
- [ ] 中文向用户汇报：通过率、哪些没通过、能不能进入运行阶段

## 7. 风险与提示

- **缺陷分级**（test-plan §7）：S1 数据丢失/白屏/核心流程断；S2 验收不过/结果错；S3 体验问题；S4 文案对齐。
- 不要为了让测试变绿而改断言或更新基线；基线更新须经用户确认并写明原因。
- 测试失败先通俗解释原因，再给修复方案；不跳过、不带着失败下结论。
- 结束时确认 0.1 固定检查：`step-10-deploy.md` 已生成。
