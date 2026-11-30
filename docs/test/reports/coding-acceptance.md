# 编码阶段独立验收报告（窗口 8）

- **执行日期**：2026-11-30
- **基线**：tag `v1.0.0-rc`（提交 `cbdcf84`）；HEAD `d9b96b2`（rc 之后 2 个文档级提交，brief 允许）
- **角色**：独立验收，不参与实现；本窗口未改 `src/**` 与 `docs/spec/**`
- **spec 依据**：0.1、3.4、第 8 节、附录 B/C（按 `spec-index.md` 锚点局部读取）

---

## 1. 四条命令执行结果（本窗口实测，2026-11-30）

| 命令 | 结果 | 与 step-7 基线对照 |
|---|---|---|
| `npm run typecheck` | ✅ 0 错误（exit 0） | 一致 |
| `npm test` | ✅ **38 文件 / 249 条全过**（exit 0） | 一致（249） |
| `npm run test:e2e` | ✅ **50 条全过**，53.0 s（exit 0） | 一致（50） |
| `npm run build` ✅ | ✅ tsc + vite 成功，1.30 s；产物 `dist/`（index 0.40 kB、CSS 17.21 kB、JS 86.84+232.19 kB） | 一致 |

对照 brief 参考基线「typecheck 0；单元 249；e2e 50；build 成功」——**全部复现同量级，无回退**。

> e2e 运行会自动重拍 `docs/design/baselines/` 中 V-06、V-10 两张 PNG（动画相位/渲染微差，step-5 报告 §5.5 已说明该现象）；验收结束已 `git restore` 还原，工作区保持干净。

---

## 2. 八项检查与证据

### 检查 1：现有功能可用；3 处允许缺陷已修 —— ✅ 通过

- 3 处缺陷（spec 3.4）修复证据见 `docs/test/reports/step-2.md` §2：
  1. mL/μL 混用 → 内部统一 μL：`tests/domain/units.test.ts`、`tests/domain/archive.test.ts`
  2. 校验分散/静默截断 → `src/domain/validation.ts` 唯一入口：`tests/domain/commands.test.ts`、`tests/domain/part-c.test.ts`
  3. 弃去设备容器消失 → 容器回台面（BR-07）：`TC-CHAR-004`、`tests/domain/store.test.ts`
- step-2 报告结论「**通过**」（行 8）；step-3 结论「**通过**」（剧本一纯鼠标走通）。
- 本窗口全量回归 249+50 全过，证明现有功能持续可用。

### 检查 2：命令 / 事件 / 存档 / 重放 / 删除 / 一次性用品 / 设备状态符合 spec —— ✅ 通过

| 维度 | 用例口径（`test-cases.md` Grep 抽取，未整读） | 证据 |
|---|---|---|
| 命令入口 | `TC-API-CMD-001～010`（B3，行 137） | `tests/domain/commands.test.ts` 随全量通过 |
| 状态机 | `TC-UNIT-STATE-001～010`（A5，行 66） | 同上；非法转移不改状态 |
| 删除与重放 | `TC-UNIT-DEL-*`（A6）、`TC-API-REPLAY-*`（B6） | `tests/domain/steps.test.ts` |
| 一次性用品 | `TC-UNIT-SINGLE-*`（A3）、特征 `TC-CHAR-*` 001～025 | `tests/domain/oneTime` 相关用例 |
| 存档 | `TC-API-STORE-001～008`（B4） | `tests/domain/archive.test.ts`、`storeRoundtrip.test.ts` |
| 事件 | 7 种触发操作（step-6 §3 S6-01） | `eventsForAction` 单测 7 条 |

step-4 结论「**通过**」、step-5 出口核对（TC-E2E-006 只改配置）、step-6 TC-RULE 001～014 全 ✅、step-7 全量回归无回退——各步报告自证齐全（`docs/test/reports/step-1.md`～`step-7.md` 均存在）。

### 检查 3：旧存档迁移不丢数据 —— ✅ 通过

- `TC-CHAR-MIG-001～005`（test-cases 行 331–335）由 `tests/domain/archiveFixtures.test.ts` 覆盖（文件头注释明确标注）。
- 夹具齐备：`tests/fixtures/archive-v1-basic.json`、`archive-v1-devices.json`、`archive-v1-corrupt.json`（data-formats §5 要求的三个）。
- 转不了的动作保留原始数据：`src/domain/migrate.ts` 行 167–168、218–219 生成 `type: 'UNSUPPORTED'` + `payload.originalPayload: { ...action }`。
- 损坏存档降级空实验台（`archive-v1-corrupt.json` + D-60）。

### 检查 4：内容包、规则接口、11 种表现、错误隔离 —— ✅ 通过

- 内容包：`TC-API-CP-001～006`（B2）；`tests/domain/contentPack.test.ts` + `tests/e2e/contentPack.spec.ts` 全过；「只改配置」由 `tests/e2e/configOnly.spec.ts`（TC-E2E-006）验证。
- 规则接口：`TC-RULE-001～014`（B7）step-6 §3 逐条 ✅；错误隔离 = TC-RULE-012（E-006/009/010/011 单条跳过、好规则保留）。
- 11 种表现：`src/canvas/effects.ts` 行 12–15 `EffectType` 恰为 11 个（noChange、colorChange、turbidity、precipitate、bubbles、mist、temperatureHint、volumeChange、addComponent、consumeComponent、text）；step-4 报告「11 种合法表现全部通过 validateEffect」。
- 剧本四：`tests/e2e/rules.spec.ts` TC-E2E-004 通过（变色→无变化→删除→恢复）。
- 指南：`docs/rules/rules-guide.md`（325 行）+ `docs/rules/example-rules.json` 可运行；生产 `public/rules/rules.json` 保持空（D-11）。

### 检查 5：视觉基线 V-01～V-10 齐全并经用户确认 —— ✅ 通过（带提示）

- 文件：`docs/design/baselines/` 下 **10 张** PNG（v1-v01～v1-v10，1600×900），与 `visual-style.md` §8 清单一一对应。
- 用户确认链：step-4 结论「V-01～V-10 经用户确认（2026-11-27 闭环）」；step-5 重拍后用户评审「通过了」（brief §3.5 记载）；step-7 因文字对比度微调自动重拍，报告 §5.2 已说明。
- 提示：step-7 报告建议「若要求像素级零差，需再人工扫一眼」——归入风险，非阻断。

### 检查 6：性能达标 —— ✅ 通过

| 用例 | 规格 | 实测（step-7 + 本窗口复现） |
|---|---|---|
| TC-PERF-001 帧耗时 | p95 ≤ 16 ms | p95 ≈ 4.1 ms |
| TC-PERF-002 回放 1000 步 | ≤ 1 s | ≈ 21 ms（本窗口日志：19.9 ms） |
| TC-PERF-003 悬停→菜单 | < 100 ms | ≈ 3–8 ms |

已知口径差：PERF-001 自动化采样 5 s（规格写 60 s），60 s 内存未单独自动化——归入一般项/风险。

### 检查 7：文档与 spec 一致；README / 部署可照做 —— ✅ 通过（带 2 条一般项）

- 根 `README.md`：npm install/dev/build/preview/typecheck/test/test:e2e 命令齐全，链接到 spec、规则指南、部署、发布说明。
- `docs/deploy/README.md`：构建 → `dist/` → 三种静态托管方式 → 本地验证，可照做（spec 7.6）。
- `docs/RELEASE.md`：v1.0.0-rc 功能一览、已知边界、规则路径。
- `docs/README.md` 状态表：编码 ✅ 第 1～7 步完成、测试 ✅ 报告齐全、运行 ✅ 文档已建。
- `data-formats.md` §1.6 已按方案 B 补「离心机 minutes 仅展示」说明（行 255），与 D-09 一致，消除 step-5 遗留矛盾。
- **一般项**（见 §3）：`implementation-plan.md` 头部进度与 `docs/README.md` 业务设计行仍停留在第 3/4 步时点。

### 检查 8：git tag 齐全；工作区干净 —— ✅ 通过

- `git tag` 实测 10 个，brief 期望的全部在列：`v0.1.0-baseline`、`spec-v1.5`、`step1-spike`、`step2-core`、`step3-interaction`、`step4-visual`、`step5-content`、`step5-shaker-fit`（中间 fix）、`step6-rules`、`v1.0.0-rc`。
- `git log v1.0.0-rc..HEAD`：仅 `b4df053`、`d9b96b2` 两个 docs 提交（brief：「仅文档级后续提交」允许）。
- `git status`：干净（验收过程中 e2e 重拍的 PNG 与意外改动已全部 restore）。

---

## 3. 未通过项

### 阻断（0 项）

无。

### 严重（0 项）

无。

### 一般（3 项）

| # | 问题 | 证据 | 影响 |
|---|---|---|---|
| G-1 | `docs/plan/implementation-plan.md` 头部「最后更新：2026-11-26」「当前进度…下一步是第 4 步」已过期（实际第 4～7 步已完成、tag 已打） | 行 9、24 | 纯导航信息过期，不影响代码与测试 |
| G-2 | `docs/README.md` 业务设计行仍写「视觉规范待第 1、4 步验证」（第 4 步基线已确认） | 行 17 | 状态表过期，同上 |
| G-3 | Vite「public 目录 import」警告持续出现（build/e2e 均通过） | e2e 输出原文；step-5 §5.4、step-7 §5.1 已记录 | 已知警告，运行时以 fetch 为准 |

> 另有已知问题（step-7 handoff ④，按 brief 归一般/风险、不作阻断）：`recording.holdSec` 未接录制弹窗；PERF-001 采样 5 s vs 规格 60 s；backlog B-01～B-05 为 v1.1 候选；step-7 后基线 PNG 重拍过。

## 4. 风险

1. **基线 PNG 非确定性**：e2e 每次运行可能重拍 V-06/V-10（本次实测）。像素差 ≠ 逻辑回归；如需像素级零差，建议按 `visual-style.md` §8 人工打开目录扫一眼 10 张图。
2. **独立性边界**：本验收以命令输出、文件证据与各步报告自证为准，未人工逐条走完 spec 8.8 四个剧本（对应 e2e 已覆盖剧本一/三/四，剧本二由交互用例覆盖）。
3. **HEAD 与 tag 关系**：HEAD 不在 `v1.0.0-rc` 上，领先 2 个文档提交（brief 明确允许）；若需精确复现 rc，可 `git checkout v1.0.0-rc`。

## 5. 最小修复任务清单（不自行大改，供用户裁定）

无阻断/严重项，**无需开修复窗口即可进入测试阶段**。以下为可选文档小勘误（各 1～2 行，可在测试窗口顺手做或单独一笔 docs 提交）：

1. `implementation-plan.md` 行 9/24：更新「最后更新」与「当前进度」至第 7 步完成、tag `v1.0.0-rc`。
2. `docs/README.md` 行 17：业务设计状态改为「✅ 已确认（含第 4 步视觉基线）」。
3. （可选，非必须）Vite public import 警告：JSON 移入 `src/` + 拷贝插件——涉及构建配置，建议留到 v1.1。

## 6. 结论

# ✅ 可以进入测试阶段

理由：四条命令全过且与 step-7 基线一致；八项检查全部通过；无阻断、无严重项；3 条一般项均为文档时效/已知警告，不违反 spec 硬约束、不影响核心路径。

**本窗口不直接进入测试阶段**——结论交回用户裁定；由用户按 runbook §11 开窗口 9。

---

## 7. 交付物核对（brief §6）

- [x] `docs/test/reports/coding-acceptance.md`（本文件）
- [x] 四条命令结果写入 §1
- [x] 八项检查均有证据（§2）
- [x] 按 TEMPLATE 生成 `docs/plan/briefs/step-9-test.md`
- [x] commit（信息带 `acceptance`/`step8`）
- [x] 不直接进入测试阶段；中文向用户汇报
- [x] 无阻断项，未开修复窗口
