# 第 5 步 内容与配置报告

- **基线 tag**：`step4-visual` → **目标 tag**：`step5-content`
- **执行日期**：2026-11-27 ～ 2026-11-28
- **spec 依据**：3.4 第 5 步、6.5 扩展点 X1/X5、4.4 E1（US-03～07）、data-formats §1/§2

## 1. 已完成内容（S5-01～S5-07）

| 任务 | 完成情况 |
|---|---|
| S5-01 内容包 JSON 化 | ✅ `public/content/content-pack.json` 成为唯一数据源（17 容器/7 设备/5 工具/7 试剂）；启动 fetch→校验→`useIndex`；非法包只读错误页（文件/条目/字段/原因）；真实摇瓶 segments（equipment-dimensions §4.2）替换圆柱近似；摇床真实尺寸 540×720×525 mm、230 mm 槽位落地 |
| S5-02 试剂编辑器 | ✅ `ReagentEditor`（名称/颜色/瓶装量/外观/实时预览）；`saveCustomReagent`/`deleteCustomReagent` 入库与存档；内置试剂无删除入口；自定义试剂派生库存瓶入索引 |
| S5-03 器材库 UI | ✅ 分类/搜索/拖拽/双击沿用并验证；**可收起**（`«`/`»`）；TC-INT-013 新 e2e |
| S5-04 方案导入导出 | ✅ 完整方案 export→clear→import 一致（含自定义试剂/时间线/字幕字段）；旧 v1 `.json` 迁移（体积×1000、补建试剂瓶）；**保存失败提示**（`saveCurrent` 返回布尔 + toast），配额满不阻断 |
| S5-05 配置更新流程 | ✅ 全局配置 `config/app.json` 启动加载（非法/缺失→默认值+提示）；内容包版本不一致提示；缺条目标失效其余正常（CP-006 e2e×3） |
| S5-06 验收 | ✅ **TC-E2E-006 通过**：仅向内容包注入 NaOH + 2500 mL 摇瓶，刷新后库中出现、可放置、可加液（见第 4 节证据） |
| S5-07 报告/tag | ✅ 本报告 + handoff + `step-6.md` + commit + tag |

## 2. 主要代码改动

| 文件 | 改动 |
|---|---|
| `public/content/content-pack.json` | **新建**：首版完整数据（6 摇瓶真实几何 + 7 库存瓶 + 摇床真实尺寸 + 3 移液枪 + 7 类一次性用品定义） |
| `src/data/defaultPack.ts` | 同步导入 + 校验 + `buildIndexWithLegacy`（测试与默认索引） |
| `src/data/catalog.ts`、`src/data/items.ts` | 内容包 → 界面目录派生；`ITEMS`/`ITEM_MAP` 动态化（只改 JSON 即出现新条目） |
| `src/data/currentIndex.ts` | 运行时索引；canvas 几何经此读包 |
| `src/domain/contentPack.ts` | 新增容量校准校验（CP-004）、槽位 accepts 校验（CP-005）、`buildIndexWithLegacy`、**缺瓶试剂自动补库存瓶**（US-07） |
| `src/domain/customReagents.ts` | 自定义试剂 → 索引叠加派生 |
| `src/domain/transitionalPack.ts` | 收缩为兼容再导出（数据源唯一化，14 个既有测试零改动） |
| `src/engine/store.ts` | `defer` 启动 + `useIndex`（版本提示）+ `useGlobalConfig`/`appendNotice` + 自定义试剂 CRUD + 保存失败提示 |
| `src/main.tsx`、`src/components/PackErrorPage.tsx` | 启动流程（config→pack→校验→渲染）与只读错误页 |
| `src/canvas/geometry.ts` | 摇瓶外形/液面表改为读内容包 `geometry`（FLASK_DIMS 仅回退）；摇床尺寸 405×540 |
| `src/domain/layout.ts`、`src/canvas/drawItems.ts` | 摇床真实尺寸（405×540 px、摇板区 450 px、主机条 90 px）；槽位按内容包毫米坐标排布 |
| `src/components/ItemLibrary.tsx`、`ReagentEditor.tsx`、`Inspector.tsx` | 新建/编辑/删除入口、可收起、未知试剂显示 |
| `src/domain/storage.ts` | `saveCurrent` 返回成功与否（配额提示） |

## 3. 测试结果（出口条件 5）

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | **0 错误** |
| `npm test` | **32 文件 / 206 条全过**（step5-content 时点 204 条；后续 3 个 bugfix 各增测试：layout 缩小 +1、命中顺序 +1，另 e2e 闪烁探针 +1 计入 e2e） |
| `npm run test:e2e` | **41 条全过**（step5-content 时点 40 条；+1 为拖动闪烁探针 flicker-probe） |
| `npm run build` | **成功**（App 代码分割为独立 chunk） |

本步测试 ID 覆盖：`TC-API-CP-001～006`、`TC-API-CUSTOM-001～005`、`TC-API-STORE-003～008`、`TC-INT-013`、`TC-E2E-002`（既有场景回归）、`TC-E2E-006`。

> **tag 后续修复（不影响交付物）**：`step5-content` 之后按用户反馈追加 3 个独立 fix 提交——摇床显示缩小 0.55 + 槽内摇瓶等比缩小（`c15b9c9`）、命中顺序改为按绘制层序倒查（`6b08b3d`）、拖动闪烁修复（`9814a02`）。目标 tag 不变；测试数字为当前 HEAD 实测值。

## 4. 出口条件核对与「只改配置」证据（TC-E2E-006）

1. **只改配置**：`tests/e2e/configOnly.spec.ts` —— 用路由拦截向站点注入「用户改过的」内容包（+`naoh` 试剂、+`flask-2500` 摇瓶，**纯 JSON 无代码改动**，等价于替换 `public/content/content-pack.json` 后刷新）：
   - ✅ 器材库自动出现「NaOH」「2.5L摇瓶」
   - ✅ 放置 NaOH 出库存瓶（索引自动补 `bottle-naoh`）
   - ✅ 放置 2.5L 摇瓶 + 加液 200 mL 生效；双击放置同样可用
2. **完整首版数据**：CP-001 断言 6 摇瓶/7 试剂/摇床/3 移液枪/7 类一次性/1 种枪头/1 个枪头盒。
3. **启动加载/校验/版本提示**：非法包→只读错误页（CP-002/003/004/005 单测）；版本不一致→toast「内容包版本已变化」（CP-006a）；config 非法→提示用默认值。
4. **导出→清空→导入一致**：STORE-003（台面/标签/时间线/自定义试剂）；旧 `.json` 迁移 STORE-004；配额提示 STORE-007。
5. 四件套见第 3 节。

**您这样验**：改 `public/content/content-pack.json`——随便加一条试剂（复制一条 `reagents` 改 id/名字/颜色）和一条 `kind:"flask"` 的容器（照抄 flask-250 改 id/capacity/尺寸）→ `npm run dev` 刷新浏览器 → 左侧器材库应出现新条目 → 拖到台面/双击可用。全程不碰任何 `.ts/.tsx`。

## 5. 已知限制与差异（按规则如实报告）

1. **D-49 行为变更（按 spec 执行）**：库存瓶默认「已盖」（spec 3.4 第 5 步生效）。影响：场景内从试剂瓶吸液前需先开盖（US-10 前置）；5 个 e2e 已同步（开盖步骤）。面板精确加液路径不受影响（不查封口）。
2. **培养箱保留（您已裁定）**：按 §7.5 兼容动作可重放保留，与 data-formats「孵化器不进首版」的表述差异见会话记录。
3. **离心机参数差异**：内容包含 `minutes` 参数（沿用现网行为），data-formats §1.6 写「只有 rcf、不设时长」——**待您裁定**是否第 6 步或后续移除。
4. **Vite 警告**：`defaultPack.ts` 从 `public/` 同步 import JSON 会产生「Assets in public directory cannot be imported」警告（build/e2e 均通过）。运行时以 fetch 的站点文件为准，import 仅作测试/默认值；如需消除，可将 JSON 移入 `src/` 并加拷贝插件（涉及构建配置，未擅动）。
5. **基线 V-01～V-10 已全部重拍**（随 e2e 自动写入）。对照实验：旧代码重拍亦有 3 张发生像素级差异，说明截图存在非确定成分（动画相位/渲染微差）；V-06 为摇床真实尺寸的**预期变化**。建议您按 `visual-style.md` §8 人工评审一轮。
6. **「缺失实例显示未知器材」**：按冻结的重放契约，缺条目的 PLACE 步骤标失效、实例不创建（与 spec 8.5 失效条款一致）；属性面板对「def 缺失的实例」显示未知（自定义试剂删除场景已覆盖）。未把 PLACE 改为占位实例（那会改重放契约，需先改 spec）。
7. quickAdd 网格对 405×540 的摇床会与先前物品重叠——legacy e2e 已改用 API 放置摇床；快速放置的网格算法未动。

## 6. 下一步（第 6 步）

按 `docs/plan/briefs/step-6.md` 进入第 6 步「规则接口与文档」：事件总线完善（7 种触发操作）、规则加载/校验（E-001～E-012）、匹配与 11 种表现执行、规则版本、《反应规则编写指南》；出口 = 仅测试用模拟规则验证钩子全部可用（spec 3.4 第 6 步）。`src/domain/rules.ts` 已有加载骨架（E-001～003 已实现）与 `docs/rules/rules-guide.md` 初稿。

## 7. Handoff（一页，供第 6 步 brief 使用）

**① 完成项（tag `step5-content`）**

- 内容包 JSON 化：`public/content/content-pack.json` 唯一数据源；启动 fetch→校验→只读错误页；`buildIndexWithLegacy`（含缺瓶自动补库存瓶）。
- 界面目录由包派生（`catalog.ts` + 动态 `ITEMS`/`ITEM_MAP`）；canvas 几何读包（`currentIndex`）。
- 摇床真实尺寸落地：405×540 px（540×720 mm×0.75）、槽位按包内毫米坐标（230 mm）、摇板区 450 px、主机条 90 px；e2e/layout.test/基线已同步。
- 试剂编辑器 + 自定义试剂 CRUD（派生库存瓶、随方案存档、删除确认/未知显示）。
- 器材库可收起；全局配置 `config/app.json` 启动接入；保存失败提示；内容包版本不一致提示。
- 退出条件「只改配置」已由 TC-E2E-006 验证（路由注入等价替换文件+刷新）。

**② 测试结果**：typecheck 0；单元 32 文件 206 条；e2e 41 条；build 成功。基线 V-01～V-10 重拍（原因见报告第 5.5 节）。

**③ 冻结/变更的接口**

- `StorageAdapter.saveCurrent` 返回 `boolean`（新增返回值，配额提示用）。
- `LabStore` 新增：`useIndex`/`useGlobalConfig`/`appendNotice`/`saveCustomReagent`/`deleteCustomReagent`/`customReagents`/`reagentUsageCount`；构造支持 `defer`。
- 索引构建统一走 `buildIndexWithLegacy`（reagent↔bottle 映射 + 缺瓶补齐）。
- **未改**：存档格式字段、engine 命令/状态机/重放契约、`rules.json` 结构。

**④ 未完成/移交本步**

1. **规则引擎接线（S6-01～S6-06）**：匹配→写表现→时间线标注；`TC-RULE-001～014`、`TC-E2E-004`；`src/domain/rules.ts` 只有加载校验骨架（E-001～003），匹配/执行未实现。
2. **离心机 `minutes` 参数与 data-formats §1.6 差异**（报告 5.3）——待用户裁定后处理。
3. 录制字幕/停留时间 = 第 7 步，未动。
4. Vite public import 警告（报告 5.4）——如需消除需改构建配置。
5. 基线人工评审（报告 5.5）待用户确认。

**⑤ 不要重复读**：spec 全文、data-formats、test-cases、implementation-plan、coding-runbook、step-1～4 报告。按 `spec-index.md` 锚点按需读；第 6 步重点锚点：**6.6 反应规则（849 行起 80 行）**、**8.7 规则扩展测试（1190 行起 25 行）**、7.2 数据流（987 行起）。测试用 `Grep "TC-RULE-0"` 从 test-cases 抽取。

**⑥ 测试钩子**：`__labTest` 现有 `place/addLiquid/toggleSeal/label/loadDevice/timeline/instances/...`（DEV 注入），第 6 步剧本四（TC-E2E-004）可直接复用搭景。
