# 文档总索引

> 本项目的文档按六阶段 spec coding 流程归档：**需求分析 → 原型图设计 → 业务设计 → 编码 → 测试 → 运行**。
>
> `docs/spec/lab-simulator-spec.md` 是**唯一事实来源**。其他文档只补充字段、任务、用例和视觉参数，不重复决策；与 spec 冲突时以 spec 为准，并回改下位文档。

最后更新：2026-11-27（spec v1.11）

> 📌 **新需求备忘录**：用户提出但暂不实现的需求（界面编辑规则、新建/删除耗材设备等）见 [`docs/plan/backlog.md`](plan/backlog.md)。做完主线第 7 步后评审。

## 一、按阶段归档

| 阶段 | 核心产出 | 文件 | 状态 |
|---|---|---|---|
| 1 需求分析 | 需求文档、用户故事 | `docs/spec/lab-simulator-spec.md` 第 1、2、4 节 | ✅ 完成 |
| 2 原型图设计 | HTML 原型文件 | `docs/prototype/main-interface.html`、`pipette-flow.html`、`timeline-delete.html` | ✅ 主界面已通过（P-01）；P-02 两页已经用户确认（D-71）；其余按需 |
| 3 业务设计 | 设计文档、存储设计、接口设计、术语表 | spec 第 6、7 节、附录 A；`docs/design/` 下三份下位规范 | 🟡 数据格式与尺寸已确认；视觉规范待第 1、4 步验证 |
| 4 编码 | 项目代码、任务拆解 | `src/`；`docs/plan/implementation-plan.md` | 🟡 第 1 步已完成（tag `step1-spike`）；第 2 步已完成（tag `step2-core`）；第 3 步已完成（tag `step3-interaction`）；第 4 步未开始 |
| 5 测试 | 测试用例、测试报告 | `docs/test/test-plan.md`、`docs/test/test-cases.md`、`docs/test/reports/step-1.md`、`step-2.md`、`step-3.md`；spec 第 8 节 | 🟡 计划与用例已评审；第 1、2、3 步报告通过；Part C 特征测试已落地 |
| 6 运行 | 部署文档 | spec 7.6；`docs/deploy/`（未建） | ⬜ 未开始 |

## 二、每份文档负责什么

### 需求分析

| 文档 | 内容 | 什么时候看 |
|---|---|---|
| `docs/spec/lab-simulator-spec.md` | 唯一事实来源：需求、用户故事、业务设计、编码思路、测试思路、决策记录 | 任何设计变更前 |

### 原型图设计

| 文档 | 内容 | 什么时候看 |
|---|---|---|
| `docs/prototype/main-interface.html` | 浅色系主界面原型，假数据、可点击 | 第 3 步开工前；P-02 补其余页面时 |
| `docs/prototype/pipette-flow.html` | 移液流程 7 个状态：装枪头、调量程、吸液、排液、弃枪头；假数据、可点击 | 第 3 步移液工具实现前 |
| `docs/prototype/timeline-delete.html` | 时间线悬停菜单、删除、恢复、失效、从这里继续、回放查看；假数据、可点击 | 第 3 步时间线菜单实现前 |

### 业务设计（下位规范）

| 文档 | 内容 | 什么时候看 |
|---|---|---|
| `docs/design/data-formats.md` | 内容包、存档、规则文件、全局配置的字段级格式；版本、路径、迁移、加载失败 | 第 1 步建内容包、第 2 步存档、第 5 步内容包、第 6 步规则 |
| `docs/design/visual-style.md` | 比例尺、色板、投影与光照、层序、动效、视觉基线截图清单 | 第 1 步技术验证、第 4 步拟真画面 |
| `docs/design/equipment-dimensions.md` | P-08 器材真实尺寸与几何初值 | 第 1 步开工前必须确认 |

### 编码

| 文档 | 内容 | 什么时候看 |
|---|---|---|
| `docs/plan/implementation-plan.md` | 第 0–7 步的任务拆解、依赖、验收、测试对应、完成定义 | 每次开工前看当前任务；每步结束对验收 |
| `docs/plan/coding-runbook.md` | **给项目所有者的分窗口操作手册**：每个窗口对助手说什么、检查什么、tag 是什么 | 每次开新对话前；不知道下一步做什么时 |
| `docs/plan/briefs/step-<N>.md` | **新窗口唯一必读**：本步出口、必读章节、测试 ID、文件边界、handoff | 每个新窗口；2 页，约 1–2 万 token |
| `docs/plan/briefs/TEMPLATE.md` | 写下一步 brief 的模板 | 上一步结束时，由助手生成下一步 brief |
| `docs/plan/spec-index.md` | spec 章节行号导航（Grep 锚点） | 按需读 spec 片段时；**禁止整份读 spec** |

### 测试

| 文档 | 内容 | 什么时候看 |
|---|---|---|
| `docs/test/test-plan.md` | 测试分层、环境、工具、进入/退出条件、基线管理、缺陷分级 | 每步开工前 |
| `docs/test/test-cases.md` | 带编号的用例；Part C 是 v0.1 特征测试基准 | 第 2 步前必读 Part C；其余按任务查 |
| `docs/test/reports/step-1.md` | 第 1 步技术验证报告：已完成项、测试结果、截图、待办 | 第 1 步评审时 |
| `docs/test/reports/step-2.md` | 第 2 步内核重构报告：3 处缺陷、领域层、存档迁移、测试结果、已知差异 | 第 2 步评审时 |
| `docs/test/reports/step-3.md` | 第 3 步可视化操作报告：工具与场景交互、剧本一验收、测试结果、已知限制 | 第 3 步评审时 |

### 运行

| 文档 | 内容 | 什么时候看 |
|---|---|---|
| spec 7.6 | 构建、托管、访问、数据说明、规则/内容包更新 | 收尾阶段 |
| `docs/deploy/`（待建） | 部署步骤、常见问题、更新版本 | 运行阶段 |

### 跨阶段：给您写规则用

| 文档 | 内容 | 什么时候看 |
|---|---|---|
| `docs/rules/rules-guide.md` | 面向编写者的《反应规则编写指南》：格式、表现库、示例、常见错误 | 您写规则时；第 6 步验收 US-54 |

## 三、新助手阅读顺序（省 token 版，2026-11-27 起）

> **默认只读 2 份**：`docs/plan/briefs/step-<N>.md` + `docs/plan/spec-index.md`。
> 需要细节时按 `spec-index.md` 的 Grep 锚点定位，读 100–200 行。
> **禁止整份读** `lab-simulator-spec.md`（1400+ 行）、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`。

1. 读 `docs/plan/briefs/step-<N>.md`（出口条件、必读章节、测试 ID、文件边界、handoff）。
2. 读 `docs/plan/spec-index.md`（1 页导航）。
3. 按 brief 列的章节，用 Grep 定位 → Read 局部。
4. 改代码前：**先改 spec → 再改下位文档 → 再写测试 → 最后写实现**。

完整规则见 `docs/plan/coding-runbook.md` 的 1.2、1.2.1。

## 四、维护规则

1. 状态只用三种：✅ 完成 / 🟡 初稿或进行中 / ⬜ 未开始。
2. 新增文档必须在本索引登记，否则视为临时文件。
3. 下位文档不复制 spec 的决策表，只写字段、任务、用例、参数；引用 spec 的编号。
4. 每份文档顶部注明依据的 spec 版本；spec 升版后检查受影响的下位文档。
5. 文档与代码不一致时，先判断哪边对：设计以 spec 为准，实现以测试为准；两者都要回改。
