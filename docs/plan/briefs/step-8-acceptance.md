# Step 8 Acceptance Brief · 编码阶段独立验收

> **新窗口唯一必读文档**（约 2–4 页）。本窗口角色是**独立验收**，默认**不写代码**，只检查、出报告。
> **禁止整份读** spec / data-formats / test-cases / implementation-plan / coding-runbook。
> 用 `spec-index.md` 锚点定位：`^### 0.1`、`^## 8\.`、`^## 附录 B`、`^## 附录 C`。

---

- **步骤名称**：编码阶段总检查（独立验收，runbook 窗口 8）
- **基线 tag**：`v1.0.0-rc`（HEAD 应与该 tag 一致或仅文档级后续提交）
- **目标产出 tag**：无新功能 tag；若修复阻断项则由修复窗口打 `v1.0.0-rc2`
- **依赖**：第 0～7 步全部完成；`docs/test/reports/step-1.md`～`step-7.md` 齐全；工作区应干净

## 1. 出口条件（验收用）

1. 产出 **`docs/test/reports/coding-acceptance.md`**，含：通过项 / 未通过项（阻断·严重·一般）/ 风险 / 最小修复清单 / **结论**。
2. 结论只能是「**可以进入测试阶段**」或「**不可以**」；有**阻断**项则结论必须为「不可以」。
3. 逐项核对第 0～7 步出口并给**证据**（命令输出、文件路径、截图名、提交号/tag）。
4. 运行并记录：`npm run typecheck`、`npm test`、`npm run test:e2e`、`npm run build`。
5. 本窗口**不直接进入测试阶段**；把结论交回用户裁定。
6. **0.1 固定检查**：结束时确认 `docs/plan/briefs/step-9-test.md` 已由本窗口按 TEMPLATE 生成（窗口 8 交付物第 4 项）。

## 2. 必读（按需，禁止整份读）

| 文档/章节 | Grep 锚点 / 读法 | 读多少 | 为什么 |
|---|---|---|---|
| spec 0.1 | `^### 0.1` | 70 行 | 工作区约定、协作规则 |
| spec 3.4 实现顺序 | `^### 3.4` | 70 行 | 七步出口对照 |
| spec 第 8 节 | `^## 8\.` | 140 行 | 测试清单总口径 |
| spec 附录 B | `^## 附录 B` | 12 行 | E1～E6 需求追踪 |
| spec 附录 C | `^## 附录 C` | 85 行 | 决策 D-xx 抽查 |
| `docs/plan/spec-index.md` | — | 全文 1 页 | 导航 |
| `docs/README.md` | — | 全文 | 文档索引与状态 |
| `docs/plan/implementation-plan.md` | 各步「出口」行 + 第 8/9 节 | 局部 | S7 与 DoD |
| `docs/test/test-plan.md`、`test-cases.md` | 按需 `Grep "TC-"` | 局部 | 用例编号口径 |
| `docs/test/reports/step-1.md`～`step-7.md` | 每份「结论」+ Handoff | 局部 | 各步自证 |
| `docs/design/data-formats.md` §2、§5 | `^## ` 章节号 | 局部 | 存档/迁移字段 |
| `docs/design/visual-style.md` §8 | 基线清单 | 局部 | V-01～V-10 |
| `docs/RELEASE.md`、`docs/deploy/README.md`、根 `README.md` | — | 全文 | 发布与部署可照做 |

**禁止整份读**：`lab-simulator-spec.md`、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`。

## 3. 检查清单（窗口 8 八项，逐项给证据）

1. **现有功能可用；3 处允许缺陷已修**  
   - 3 处缺陷（step-2 报告 §2）：mL/μL 统一、校验只在命令层、弃去设备容器回台面。  
   - 证据：`docs/test/reports/step-2.md` + 相关单测/e2e 名称。
2. **命令 / 事件 / 存档 / 重放 / 删除 / 一次性用品 / 设备状态符合 spec**  
   - 用例口径：`TC-API-CMD-*`、`TC-UNIT-STATE-*`、`TC-UNIT-DEL-*`、`TC-CHAR-*` 等（`Grep` 抽取，不整读）。
3. **旧存档迁移不丢数据**  
   - `TC-CHAR-MIG-001～005`；夹具 `tests/fixtures/archive-v1-*.json`；UNSUPPORTED 保留 originalPayload。
4. **内容包、规则接口、11 种表现、错误隔离可用**  
   - `TC-API-CP-*`、`TC-RULE-001～014`、`TC-E2E-004/006`；指南 `docs/rules/rules-guide.md`。
5. **视觉基线 V-01～V-10 齐全并经用户确认**  
   - 路径 `docs/design/baselines/`（10 张）；用户确认记录：step-4 报告结论 + 本会话对 step-5 重拍的评审（用户已答「通过了」）。  
   - 注意：step-7 因文字对比度微调自动重拍过 PNG，验收时核对文件存在与 step-7 报告 §5.2 说明。
6. **性能达标**  
   - TC-PERF-001～003；step-7 实测 p95≈4 ms、1000 步≈21 ms、悬停≈3–8 ms。
7. **文档与 spec 一致；README / 部署可照做**  
   - 根 README、`docs/deploy/README.md`、`docs/RELEASE.md`、`docs/README.md` 状态表。
8. **git tag 齐全；工作区干净**  
   - 期望 tag 至少含：`v0.1.0-baseline`、`spec-v1.5`、`step1-spike`～`step6-rules`、`v1.0.0-rc`（另有 `step5-shaker-fit` 为中间 fix tag）。  
   - `git status` 干净；`git describe --tags --exact-match HEAD` 或说明 HEAD 与 `v1.0.0-rc` 的关系。

**运行命令（原样执行并贴进报告）：**

```bash
npm run typecheck
npm test
npm run test:e2e
npm run build
```

**参考基线（step-7 交付时实测，验收应复现同量级）：** typecheck 0；单元 249；e2e 50；build 成功。

## 4. 文件边界

| 允许改 | 不许碰（除非另开修复窗口并先问用户） |
|---|---|
| **`docs/test/reports/coding-acceptance.md`（本窗口主产出）** | `src/**`（本窗口默认不改代码） |
| `docs/plan/briefs/step-9-test.md`（按 TEMPLATE 生成，写进交付物） | `docs/spec/**` |
| 仅在用户明确要求的极小范围勘误 | 存档格式、规则结构、已通过测试断言 |

- 若发现**阻断/严重**问题：写进报告的「最小修复清单」，**不要自行大改**；由用户开修复窗口（runbook 10.4）。
- 修复窗口完成后复验，再考虑 `v1.0.0-rc2`。

## 5. 上一步交接（handoff，来自 step-7 报告第 6 节）

**① 完成项（tag `v1.0.0-rc`，提交 `cbdcf84`；backlog 补录 `b4df053`）**

- S7-01～S7-06：全量回归、性能、视频字幕停留、迁移夹具、可访问性、README/部署/发布说明。
- 方案 B：离心机 `minutes` 仅展示（data-formats §1.6）。
- 报告：`docs/test/reports/step-7.md`（含四要素 handoff）。

**② 测试结果**：typecheck 0；单元 **249**；e2e **50**；build ✅。

**③ 冻结/变更的接口**

- **未改**：存档 formatVersion=2、engine 命令/状态机、rules.json 结构、E-001～012 语义。
- **新增（非破坏）**：store 字幕/表现同步 API；recorder `buildTimeline` 导出；`__labTest` 扩展。

**④ 已知问题（验收时按「一般/风险」核对，勿当阻断除非证据表明违反 spec）**

1. Vite「public 目录 import」警告（build/e2e 通过）。
2. `config/app.json` 的 `recording.holdSec` 未接到录制弹窗（UI 默认 2 s）。
3. backlog B-01～B-05 为 v1.1 候选，不属 v1.0-rc 范围。
4. PERF-001 自动化采样 5 s（规格写 60 s）；60 s 内存未单独自动化。
5. step-7 后基线 PNG 因文字色微调重拍过。

**⑤ 测试钩子**：`__labTest` 含 place/addLiquid/timeline/setCaption/exportJson/importJson/saveReagent 等（DEV）。

**不要重复读**：spec 全文、五份大文档全文、step-1～7 报告全文。按锚点与「结论/Handoff」局部读。

## 6. 交付物

- [ ] `docs/test/reports/coding-acceptance.md`（通过项 / 未通过项分级 / 风险 / 最小修复清单 / 结论）
- [ ] 四条命令的执行结果写入报告
- [ ] 八项检查均有证据（文件、命令输出、tag、截图名）
- [ ] **按 TEMPLATE 生成 `docs/plan/briefs/step-9-test.md`**（供窗口 9 测试阶段）
- [ ] commit（信息带 `acceptance` 或 `step8`）
- [ ] **不**直接进入测试阶段；中文向用户汇报：结论、未通过项、建议下一步
- [ ] 若有阻断项：等用户开修复窗口，不在本窗口顺手修

## 7. 风险与提示

- **独立性**：本窗口不参与实现；避免「自己查自己」——以命令输出与文件证据为准。
- **分级口径**：阻断 = 违反 spec 硬约束或核心路径不可用；严重 = 功能缺损但有绕过；一般 = 文档/体验/已知警告。
- **视觉**：PNG 像素差不等于逻辑回归；对照 step-4/5/7 报告说明，必要时人工打开目录看图。
- **测试失败**：先解释原因，不跳过、不带着失败下结论。
- **用户开窗话术**：runbook §10.2（先发 1.2 短开场，再发窗口 8 提示词；基线 `v1.0.0-rc`、工作区干净）。
