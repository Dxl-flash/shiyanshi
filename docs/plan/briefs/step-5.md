# Step 5 Brief · 内容与配置

> **新窗口唯一必读文档**（约 2 页）。读完本文件 + 按需读下面列的 spec 章节即可开工。
> **禁止整份读** spec / data-formats / test-cases / implementation-plan / coding-runbook。

- **步骤名称**：第 5 步 内容与配置（spec 3.4）
- **基线 tag**：`step4-visual`（工作区必须干净）
- **目标 tag**：`step5-content`
- **依赖**：第 4 步已完成；`docs/design/data-formats.md` §1（内容包）、§2（存档）；`docs/design/equipment-dimensions.md` §1/§3

## 1. 出口条件（验收用）

1. **新增一种试剂 + 一种摇瓶规格只改配置**（JSON），不改代码；界面自动出现且可用。
2. 内容包含完整首版数据：6 种摇瓶、7 种试剂、摇床、3 支移液枪、7 类一次性用品。
3. 启动加载/校验：非法包给出“文件/条目/字段/原因”；版本不一致有提示。
4. 方案导出 → 清空 → 导入，台面/自定义试剂/时间线一致；旧 `.json` 仍可导入。
5. `npm run typecheck`、`npm test`、`npm run test:e2e`、`npm run build` 全过。

## 2. 必读（按需，禁止整份读）

用 `docs/plan/spec-index.md` 定位；**优先 Grep 标题锚点**。

| 文档/章节 | Grep 锚点 | 读多少 | 为什么 |
|---|---|---|---|
| spec 6.5 配置与扩展 | `^### 6.5` | 15 行 | 8 个扩展点 X1–X8 |
| spec 7.3 数据结构 | `^### 7.3` | 40 行 | 内容包、存档字段 |
| spec 4.4 E1（US-03/04/05/06/07） | `^### 4.4` | 40 行 | 试剂编辑器与配置的验收标准 |
| `docs/design/data-formats.md` §1 | `^## 1\.` | 120 行 | **本步主规范**：内容包字段、校验规则、几何格式 |
| `docs/design/data-formats.md` §2 | `^## 2\.` | 80 行 | 存档结构（导入导出用） |
| `docs/design/equipment-dimensions.md` §1、§3 | `^## 1\.`、`^## 3\.` | 60 行 | 摇瓶真实尺寸、摇床 540×720×525 / 槽位 230 |
| `docs/test/reports/step-4.md` 第 8 节 | handoff | 60 行 | 上一步交接（见第 5 节） |

## 3. 相关测试用例（只做这些 ID）

- 内容包：`TC-API-CP-001`～`006`
- 自定义试剂：`TC-API-CUSTOM-001`～`005`
- 存储/导入导出：`TC-API-STORE-003`～`008`
- 器材库交互：`TC-INT-013`、`TC-E2E-002`
- 验收：`TC-E2E-006`（只改配置扩展）

> 用 `Grep "TC-API-CP-00"` 从 `test-cases.md` 抽取，**不整读**。

## 4. 任务清单（S5-01～S5-07，顺序执行）

| 编号 | 任务 | 主要测试 |
|---|---|---|
| S5-01 | 内容包 JSON 化：完整首版数据；启动加载/校验/版本提示 | TC-API-CP-001～005 |
| S5-02 | 试剂编辑器：名称、颜色、瓶装量、外观、实时预览、保存/删除 | TC-API-CUSTOM-001～005 |
| S5-03 | 器材库 UI：分类、搜索、取用点、拖拽、双击、可收起 | TC-E2E-002、TC-INT-013 |
| S5-04 | 方案导入/导出：`.lab.json`、旧 `.json` 兼容、版本与迁移提示 | TC-API-STORE-003～008 |
| S5-05 | 内容包/全局配置更新流程：替换文件、刷新、版本不一致提示 | TC-API-CP-006 |
| S5-06 | 验收：新增试剂 + 摇瓶规格只改配置 | TC-E2E-006 |
| S5-07 | 报告、handoff、**生成 step-6.md**、tag `step5-content` | 汇总 |

## 5. 文件边界

| 允许改 | 不许碰（除非先改 spec 并停下来问） |
|---|---|
| `src/data/**`（内容包加载、`items.ts` 迁移） | `src/engine/**` 的命令、状态机、重放契约（第 2 步冻结） |
| `src/canvas/geometry.ts`、`dimensions.ts`（改为读内容包） | 存档格式结构（`data-formats.md` §2 的字段） |
| `src/components/ItemLibrary.tsx`、试剂编辑器、`Toolbar.tsx`（导入导出 UI） | 规则引擎与 `rules.json`（第 6 步） |
| `public/content/content-pack.json`、`public/config/app.json` | `docs/spec/**` |
| `EQUIPMENT_BOX`、`drawShaker`（设备真实尺寸落地） | 已通过的测试断言（除非行为按 spec 变更） |

## 6. 上一步交接（handoff，来自 step-4 报告第 8 节）

**① 完成项（tag `step4-visual`）**

- 浅色主题全量落地（色板 token 见 `visual-style.md` §3，`styles.css` 为准）。
- 2.5D 层序/统一光照/选中悬停按 `visual-style.md` §2/§4（`render.ts` + `onLayer`）。
- 容器几何库：`domain/dimensions.ts`（真实 mm + `SCALE=0.75`）、`canvas/geometry.ts`（mm→px、体积→液面查表、`itemSizePx` 绘制与命中同源）。125:5000 = 1:2.2308。
- 液体：液面椭圆 0.6、弯月面、无色四件套、±2.6° 晃动 + 2 s 阻尼、气泡、沉淀。
- 设备：摇床浅色 + 面板读数 + 状态灯呼吸 + 平台往复；摇床框 190×**208** = 上部 160 px 槽位区（2×2）+ 底部 48 px 独立主机条（`layout.ts` 的 `SLOT_AREA`）；台面一整块；槽位虚线画在设备之后。
- 封口/标签：立体透气盖（spike 结构 + 0.6 投影）；封口时标签自动上移。
- 表现库：`canvas/effects.ts` 11 种表现状态机 + `validateEffect`（与 data-formats §3.4 同构）。
- 基线 V-01～V-10 在 `docs/design/baselines/`（1600×900）。

**② 测试结果**：typecheck 0 错误；单元 28 文件 186 条全过；e2e 35 条全过；`build` 通过。性能 TC-PERF-001（50 实例 + 运行摇床）：avg 1.09 ms、p95 1.50 ms、max 6.00 ms（预算 16 ms）。

**③ 未完成项（移交本步，重点）**

1. **内容包 JSON 化时落地两件硬数据**：① 真实容器几何 `segments`（替换 `transitionalPack.ts` 的圆柱近似，`canvas/geometry.ts` 改为读内容包）；② 设备真实尺寸（摇床 540×720×525 mm、槽位 230 mm，数据在 `equipment-dimensions.md` §3，改 `EQUIPMENT_BOX` + `drawShaker` + 同步 e2e 槽位坐标与 `layout.test.ts` 断言）。
2. **4 种新摇瓶（flask-125/1000/3000/5000）现硬编码在 `src/data/items.ts`**，迁到内容包 JSON。
3. 旧面板 `legacy-panel` 加液路径替换为正式面板转移（spec 3.4 第 5 步项）。
4. 规则引擎接线（匹配→写表现→时间线标注）与 TC-RULE-006～010 = **第 6 步，本步不碰**。
5. 录制字幕/停留时间 = 第 7 步，本步不碰。
6. 改渲染后重拍受影响基线并在报告写明原因（比对规则 `visual-style.md` §8）。

**④ 测试钩子**：`__labTest` 的 `addLiquid/toggleSeal/label/loadDevice/...` 可复用于第 5、6 步搭景测试（仅 DEV 注册）。

**不要重复读**：spec 全文、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`、step-1/2/3 报告。按 `spec-index.md` 锚点按需读。

## 7. 交付物

- [ ] 代码 + 测试（第 3 节的 ID 全过）
- [ ] `docs/test/reports/step-5.md`（含 TC-E2E-006 的“只改配置”证据）
- [ ] commit，信息带 `step5`
- [ ] tag `step5-content`
- [ ] 报告末尾写一页 handoff（四要素：完成项/测试结果/未完成项/下一步）
- [ ] **按 `TEMPLATE.md` 生成 `docs/plan/briefs/step-6.md`**（用本步 handoff + `spec-index.md` 行号，禁止整份读 spec）

## 8. 风险与提示

- **出口是“只改配置”**：验收时要留下证据——您改 JSON、刷新、界面出现新试剂/新规格，全程不碰代码。
- 迁移 `items.ts` 到内容包时，**先写 TC-API-CP 系列测试再动数据**，避免静默丢条目。
- `legacy-panel` 替换要保持 spec 3.4 的“场景与面板同一命令”，结果与时间线记录一致（TC-API-CMD-009）。
- 改设备尺寸会动 `layout.test.ts` 断言和 e2e 槽位坐标，**同步改**，不要为了过测试改回旧尺寸。
- 本步不改存档字段结构；若发现必须改，先停下来问（契约变更）。
