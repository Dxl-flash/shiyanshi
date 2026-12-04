# 文档总索引

> 本项目的文档按六阶段 spec coding 流程归档：**需求分析 → 原型图设计 → 业务设计 → 编码 → 测试 → 运行**。
>
> `docs/spec/lab-simulator-spec.md` 是**唯一事实来源**。其他文档只补充字段、任务、用例和视觉参数，不重复决策；与 spec 冲突时以 spec 为准，并回改下位文档。

最后更新：2026-12-04（spec **v1.18**；1.0 tag `v1.0.0`；**v1.1 tag `v1.1.0` 已发布**）

> 📌 **v1.1.0 已发布（2026-12-04）**：backlog B-01～B-09 全做 + test-report 排期项 + US-66；含用户反馈 4 问题修复、倾倒交互改版、摇瓶 40% 上限、规则界面改造。设计见 spec v1.18；任务与收口见 [`docs/plan/implementation-plan.md`](plan/implementation-plan.md) **第 13 节**；backlog 状态见 [`docs/plan/backlog.md`](plan/backlog.md)；发布说明见 [`docs/RELEASE.md`](RELEASE.md)。

## 一、按阶段归档

| 阶段 | 核心产出 | 文件 | 状态 |
|---|---|---|---|
| 1 需求分析 | 需求文档、用户故事 | `docs/spec/lab-simulator-spec.md` 第 1、2、4 节 | ✅ 1.0 完成；✅ **v1.1 US-55～66 已实现并发布（v1.18）** |
| 2 原型图设计 | HTML 原型文件 | `docs/prototype/main-interface.html`、`pipette-flow.html`、`timeline-delete.html` | ✅ 1.0（P-01/P-02）；✅ v1.1 按需原型以文字稿验收（spec 5.6） |
| 3 业务设计 | 设计文档、存储设计、接口设计、术语表 | spec 第 6、7 节、附录 A；`docs/design/` 下三份下位规范 | ✅ 1.0 已确认；✅ v1.1 增补已写入 spec v1.18，下位文档已同步 |
| 4 编码 | 项目代码、任务拆解 | `src/`；`docs/plan/implementation-plan.md` | ✅ 1.0 第 1～7 步 + tag `v1.0.0`；✅ **v1.1 完成，tag `v1.1.0`** |
| 5 测试 | 测试用例、测试报告 | `docs/test/test-plan.md`、`docs/test/test-cases.md`、`docs/test/reports/`；spec 第 8 节 | ✅ 1.0：184 条零失败；✅ v1.1 用例与各包报告已补齐 |
| 6 运行 | 部署文档 | spec 7.6；`docs/deploy/README.md`；`docs/RELEASE.md`；`docs/test/reports/step-10.md` | ✅ 1.0 已上线：https://dxl-flash.github.io/shiyanshi/ ；✅ v1.1.0 已发布（tag `v1.1.0`） |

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
| `docs/test/reports/step-N.md` | 第 N 步报告（完成项 / 测试 / handoff） | 每步评审时；收尾见 `step-7.md` |

### 运行

| 文档 | 内容 | 什么时候看 |
|---|---|---|
| spec 7.6 | 构建、托管、访问、数据说明、规则/内容包更新 | 收尾阶段 |
| `docs/deploy/README.md` | 部署步骤、热更新、常见问题、更新版本 | 运行阶段 |
| `docs/RELEASE.md` | 版本功能、已知边界、规则文件路径 | 发布时 |
| [`docs/用户说明书.md`](用户说明书.md) | **面向第一次使用的新用户**：界面、常用操作、规则编写、录制、存档与常见问题 | 新用户上手；随版本分发 |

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
