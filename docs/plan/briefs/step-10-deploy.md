# Step 10 Brief · 运行阶段（窗口 10）

> **新窗口唯一必读文档**（约 2–4 页）。本窗口属于六阶段的「运行」，不是编码或测试。
> **禁止整份读** spec / data-formats / test-cases / implementation-plan / coding-runbook。
> 用 `spec-index.md` 锚点定位；细节按标题 Grep 后局部读。

---

- **步骤名称**：运行阶段——部署上线与运行验收（runbook 窗口 10）
- **基线 tag**：`v1.0.0-test`（测试阶段验收后的 tag；工作区应干净）
- **目标 tag**：`v1.0.0`（正式版；以用户指定为准）
- **依赖**：窗口 9 测试结论「✅ 通过，可以进入运行阶段」（`docs/test/reports/test-report.md`）

## 1. 出口条件（验收用）

1. 按 `docs/deploy/README.md` 完成**一次真实部署**（`dist/` 静态托管，三选一），链接在浏览器可直接打开，无需安装、无需登录（spec 7.6）。
2. 部署后冒烟通过：主流程可用、视频可导出（Chrome/Edge）；核对线上 `content/content-pack.json`、`rules/rules.json`、`config/app.json` 的替换更新方式与 spec 7.6 一致（不需重新构建）。
3. 运行说明到位：使用者知道「数据存在自己浏览器里、重要方案要导出备份」（spec 7.6 数据说明）。
4. **补一次手工确认**：用户照《反应规则编写指南》（`docs/rules/rules-guide.md`）独立写一条规则并触发——test-report §3.3 第 5 项的遗留闭环。
5. 打 tag **`v1.0.0`**；工作区干净；`docs/README.md` 状态表更新为运行完成。

## 2. 必读（按需，禁止整份读）

| 文档/章节 | Grep 锚点 / 读法 | 读多少 | 为什么 |
|---|---|---|---|
| spec 7.6 部署与运行 | `^### 7.6`（行 1079 附近） | 20 行 | 部署方式、线上更新、数据说明的唯一口径 |
| spec 9.1 待定事项 P-05 | `^### 9.1` | 15 行 | 托管平台选哪一种（本窗口要定） |
| `docs/deploy/README.md` | — | 全文 | 部署照做清单（step-7 产出） |
| `docs/RELEASE.md` | — | 局部 | 发布说明与已知边界 |
| `docs/test/reports/test-report.md` §5 | — | 1 页 | 未解决问题：运行阶段关注项与 v1.1 排期 |
| `docs/rules/rules-guide.md` | — | 按需抽查 | 补手工项 5 时照做 |
| spec-index.md | — | 全文 1 页 | 导航 |

**禁止整份读**：`lab-simulator-spec.md`、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`。

## 3. 相关测试用例（部署后冒烟，Grep 抽取）

- 主流程回归：`TC-E2E-001`（剧本一）、`TC-E2E-005`（旧流程）
- 视频导出：`TC-VIDEO-004`（Chrome/Edge 得到可播放 WebM）
- 可访问性抽查：`TC-ACC-001～003`
- 手工项：spec 8.8 剧本任走一个 + 指南独立写规则（出口条件 4）

> 全量自动化已在窗口 9 完成（184 条零失败），本窗口只做**部署环境冒烟**，不重跑全量。

## 4. 文件边界

| 允许改 | 不许碰（除非先改 spec） |
|---|---|
| `docs/deploy/**`（部署实操记录、链接） | `docs/spec/**` |
| `README.md`、`docs/RELEASE.md`（状态与链接更新） | 存档格式、命令/状态机契约 |
| `docs/README.md` 状态表 | `tests/**` 的已通过断言 |
| `docs/test/reports/step-10.md`（运行验收记录） | `public/**` 内容包语义 |

- 发现 spec 矛盾：**先停下来问用户**，不要自己猜。
- 托管平台选择（P-05）：**先问用户**，不要自行决定。

## 5. 上一步交接（handoff，来自 test-report）

**① 完成项**：测试阶段通过——四条命令全绿（0 / 249 / 50 / build ✅）；184 条用例零失败；S1/S2 为零；S4 两项文档勘误已完成；tag `v1.0.0-test`。

**② 冻结/变更的接口**：本窗口未改任何代码与 spec；存档 formatVersion=2、引擎命令、rules.json 结构、E-001～012 均为冻结契约，运行阶段同样不碰。

**③ 已知问题（运行阶段关注，勿当阻断）**

1. 手工项 5「用户独立写规则」缺书面闭环——出口条件 4 补做。
2. 视觉基线 PNG 非确定性（e2e 可能重拍 V-06 等）；像素差 ≠ 回归。
3. PERF-001 60 s 口径与内存增长未自动化；`recording.holdSec` 未接线；Vite public import 警告——**均排期 v1.1**。
4. backlog B-01～B-05 为 v1.1 候选（用户裁定：1.0 落地后再并入），本窗口不动。

**④ 测试钩子**：`__labTest`（DEV）仅供本地排查，部署产物不含 DEV 钩子用途说明见 README。

**不要重复读**：spec 全文、五份大文档全文、step-1～8 报告全文、test-report 已引用的章节。

## 6. 交付物

- [ ] 一次真实部署 + 可访问链接（记录进 `docs/deploy/README.md` 或运行验收记录）
- [ ] 部署后冒烟结果（出口条件 2、3）
- [ ] 手工项 5 补确认（出口条件 4，用户执行）
- [ ] `docs/test/reports/step-10.md`（运行验收记录，按 test-plan §8 模式）
- [ ] `docs/README.md` 状态表更新
- [ ] commit（信息带 `step10` 或 `deploy`）
- [ ] tag **`v1.0.0`**（以用户指定为准）
- [ ] 中文向用户汇报：部署链接、冒烟结果、1.0 是否正式落地

## 7. 风险与提示

- **P-05 托管平台未定**：开工第一件事是问用户选哪种（代码托管页面服务 / 对象存储静态网站 / 校内静态文件服务）。
- 数据在使用者浏览器里——对外说明必须写清楚「清除浏览器数据会丢，重要方案导出备份」。
- 线上更新内容包 / 规则 / 配置 = 替换文件 + 刷新，不需重新构建（spec 7.6）。
- 视频导出依赖 Chrome/Edge 的录屏能力，部署后在真实浏览器验证一次。
- 1.0 收尾后，v1.1 的候选清单已备好：test-report §4.2/§5 + `docs/plan/backlog.md`（B-01～B-05）。
