# 第 7 步 收尾报告（性能 / 视频 / 迁移 / 可用性 / 发布）

- **基线 tag**：`step6-rules`（工作区起点为 tag + 1 个 tag 后 fix `6c926e6`，用户确认）
- **目标 tag**：`v1.0.0-rc`（implementation-plan §8 S7-06 / 里程碑 `v1.0.0`；用户指定 rc）
- **执行日期**：2026-11-29 ～ 2026-11-30
- **spec 依据**：3.4 第 7 步、4.5 非功能、7.1 视频录制、7.6 部署、8.1–8.8 测试清单；D-09、D-39、D-51；data-formats §1.6/§2/§5

## 1. 已完成内容（S7-01～S7-06）

| 任务 | 完成情况 |
|---|---|
| S7-01 全量回归 | ✅ typecheck 0；单元 **249**（38 文件）；e2e **50**；build 成功。step6 的 234+42 无回退 |
| S7-02 性能 | ✅ TC-PERF-001 p95≈4 ms（≤16）；TC-PERF-002 1000 步回放 **≈21–24 ms**（≤1 s）；TC-PERF-003 悬停→菜单 **≈3–8 ms**（<100 ms） |
| S7-03 视频 + 字幕 + 停留 | ✅ `buildTimeline` 支持字幕覆盖 / 可调停留（默认 2 s）/ 表现 duration 拉长 / 已删除不录；时间线菜单「编辑字幕」；录制弹窗速度+停留；真实导出 WebM（TC-VIDEO-004） |
| S7-04 旧存档迁移 | ✅ 新增夹具 `archive-v1-basic/devices/corrupt.json` + `archiveFixtures.test.ts` 覆盖 MIG-001～005；原有内联用例仍过 |
| S7-05 可用性 / README / 部署 | ✅ 对比度达标（ACC-001）；键盘放置+面板加液（ACC-002）；状态文字不只靠颜色（ACC-003）；README 重写；`docs/deploy/README.md` |
| S7-06 发布说明 + tag | ✅ `docs/RELEASE.md`；本报告；commit + tag `v1.0.0-rc` |

## 2. 主要代码改动

| 文件 | 改动 |
|---|---|
| `src/recorder/recorder.ts` | 重写：`buildTimeline` 导出可测；`captionOverrides`、`dwellMs`、`effectDurationsByStep`、`onStep`；空时间线报错 |
| `src/engine/store.ts` | `get/setCaption`、`effectDurationsByStep`、`syncEffectsForRecord`、`refreshEffects` |
| `src/components/Timeline.tsx` | 菜单「编辑字幕」（prompt，空串回退默认） |
| `src/components/Toolbar.tsx` | 录制弹窗：每步停留 1/2/3/5 s（默认 2）；传字幕与表现时长；录制后 `refreshEffects` |
| `src/components/ItemLibrary.tsx` | 器材条目 `role=button` + Tab/Enter 快速放置（ACC-002） |
| `src/components/ToolRail.tsx` | 枪头状态点 `title`/`aria-label`（ACC-003） |
| `src/styles.css` | `--muted/--run/--amber/--danger` 加深至 ≥4.5:1；`:focus-visible` 焦点环 |
| `src/canvas/drawItems.ts` | 设备「运行中/待机/已设」文字色同步加深 |
| `src/App.tsx` | `__labTest` 增补 move/setCaption/captions/exportJson/importJson/clearAll/saveReagent 等 |
| `docs/design/data-formats.md` | **方案 B**：§1.6 注明离心机 `minutes` 仅展示、不计时（结构未改） |
| `docs/design/baselines/*.png` | e2e 重跑自动重拍（文字色调整的预期像素差） |

**未改共享契约**：存档 `formatVersion` 仍为 2；engine 命令/状态机；`rules.json` 结构；领域类型无破坏性变更。

## 3. 测试结果（出口条件）

| 命令 | 结果 |
|---|---|
| `npm run typecheck` | ✅ 0 错 |
| `npm test` | ✅ **38 文件 / 249 条** 全过（step6 基线 234 → +15） |
| `npm run test:e2e` | ✅ **50 条** 全过（step6 基线 42 → +8） |
| `npm run build` | ✅ 成功（tsc + vite） |

**第 7 步指定 ID 对照**

| ID | 位置 | 结果 |
|---|---|---|
| TC-PERF-001 | `tests/e2e/performance.spec.ts` | ✅ p95≈4.1 ms |
| TC-PERF-002 | `tests/domain/perfReplay.test.ts` | ✅ ≈21 ms |
| TC-PERF-003 | `tests/e2e/videoExport.spec.ts` | ✅ ≈3–8 ms |
| TC-VIDEO-001～005 | `videoTimeline.test.ts` + `videoExport.spec.ts` | ✅ 含真实 WebM 下载 |
| TC-CHAR-MIG-001～005 | `archiveFixtures.test.ts` + 原 `archive.test.ts` | ✅ 夹具+内联双份 |
| TC-ACC-001～003 | `accessibility.test.ts` + `accessibility.spec.ts` | ✅ |
| TC-E2E-003 剧本三 | `tests/e2e/script3.spec.ts` | ✅ |
| 全量回归 | 单元+e2e | ✅ 无回退 |

## 4. 设计要点

1. **字幕只进视频**：`captionOverrides` 以动作 id 为键存档；时间线标签仍用默认摘要（US-45 / data-formats §2.4）。
2. **停留 = max(可调 dwell, 该步表现 duration)**：规则「持续 N 秒」按真实秒数拉长（D-39 / TC-VIDEO-003）。
3. **录制时间基**：`syncEffectsForRecord(step, elapsed)` 用录制时钟，与 `renderLab({ time: elapsed })` 一致；录完 `refreshEffects()` 回到 `performance.now()` 实时基。
4. **方案 B（用户裁定）**：保留内容包 `minutes`，只改 data-formats 说明，避免旧存档 `SET_PARAM minutes` 回放变失效。

## 5. 未完成项 / 已知问题

1. **Vite「public 目录 import」警告**仍在（build/e2e 通过；运行时以 fetch 为准）——未动构建配置。
2. **视觉基线 PNG 已因文字色调整自动重拍**；step-5 用户评审结论仍有效，但若您要求像素级零差，需再人工扫一眼 V-01～V-10。
3. **`config/app.json` 的 `recording.holdSec`** 字段存在但录制弹窗未读取（UI 默认 2 s 与配置一致）；要联动可下一步做。
4. **backlog B-01～B-04**（界面编辑规则等）仍待评审，见 `docs/plan/backlog.md`。
5. TC-PERF-001 规格写「连续 60 s」，e2e 实际采样 5 s（与 step5 相同口径）；60 s 内存增长未单独自动化。

## 6. Handoff（四要素）

### ① 完成项（tag `v1.0.0-rc`）

- 收尾六任务 S7-01～S7-06 全部落地；spec 第 8 节本步相关清单全绿。
- 视频：字幕逐条编辑、停留可调、已删除不录、真实 WebM 导出。
- 迁移：三份 v1 夹具 + MIG-001～005；无法转换标失效不丢数据。
- 可访问性：对比度、键盘、状态文字；README / 部署 / 发布说明齐。
- 方案 B：离心机 `minutes` 文档口径统一。

### ② 测试结果

- typecheck 0；单元 **249**；e2e **50**；build ✅。
- PERF：帧 p95≈4 ms；1000 步 ≈21 ms；悬停 ≈3–8 ms。

### ③ 未完成 / 冻结接口

- **未改**：存档格式、engine 命令、rules.json 结构、E-001～012 语义。
- **新增（非破坏）**：store `setCaption/getCaption/effectDurationsByStep/syncEffectsForRecord/refreshEffects`；recorder `buildTimeline` 等导出；`__labTest` 测试钩子扩展。
- 遗留：Vite public import 警告；backlog 评审；`recording.holdSec` 未接线。

### ④ 下一步（候选）

1. 用户验收 `v1.0.0-rc`：跑一遍剧本一录制导出、导入旧档。
2. 评审 `docs/plan/backlog.md` B-01～B-04（要动 spec）。
3. 正式 `v1.0.0`：rc 无阻塞问题后打正式 tag（或按您指定版本）。
4. 可选：`config/app.json` → 录制默认停留联动；消除 Vite public 警告。

## 7. 交付物清单

- [x] 代码 + 测试（第 3 节 ID 全过 + 全量回归不回退）
- [x] `docs/test/reports/step-7.md`（本文件）
- [x] README 重写 + `docs/deploy/README.md`
- [x] 发布说明 `docs/RELEASE.md`
- [x] commit（信息带 `step7`）
- [x] tag `v1.0.0-rc`
- [x] 一页 handoff（第 6 节）
- [x] **按模板生成 `docs/plan/briefs/step-8-acceptance.md`**（窗口 8 独立验收 brief；补录于验收核对时）
