# 第 4 步拟真画面报告

| 项 | 内容 |
|---|---|
| 日期 | 2026-11-27 |
| 分支 / 提交 | `main`；本报告随第 4 步提交入库，tag `step4-visual` 指向该提交；确切提交号以 `git log -1` 为准 |
| 环境 | Windows 11；Node v24.15.0；Vite 5.4.21；Vitest 2.1.9；Playwright 1.65.1 + Chromium |
| 结论 | **代码与测试全部通过**；视觉基线 V-01～V-10 已产出，**待用户评审确认**（出口条件 4） |
| 基线 tag | 基线 `step3-interaction`；目标 tag `step4-visual` |
| 布局修订 | 2026-11-27 用户评审 V-06 发现：前排（槽 3/4）瓶子遮挡摇床主机的状态灯与面板读数。修订：摇床框 190×160 → **190×208**，上部 160 px 为槽位区（2×2 布局与落位公式不变），底部新增 **48 px 独立主机条**（状态灯 + 面板读数并排），瓶子最高只到槽位区底沿，物理上不可能再遮挡。同步 `layout.ts`（新增 `SLOT_AREA`）、`geometry.ts`、`layout.test.ts` 断言；e2e 槽位坐标经推算与回归验证不受影响；V-06 等基线已重拍 |
| 台面修订 | 2026-11-27 二次修订（用户意见）：台面不要分「顶板/前脸」两层两色，要**一整块台面**、分界不那么清楚、瓶子摆放允许自然重叠。修订：`drawShaker` 改为整机外壳（#DDE4EB）内嵌**一整块台面**（#C9D2DC，单一颜色，去掉前缘分界条与两段拼接），平台往复改为整块台面左右滑动；静态槽位虚线移到**设备之后、容器之前**绘制——虚线可见于台面上，瓶子放上去自然盖住一部分（重叠），拖拽高亮仍在提示层最后。基线已重拍 |

---

## 1. 已完成内容（S4-01～S4-08）

| 任务 | 结果 |
|---|---|
| S4-01 全量切浅色 | ✅ `styles.css` 按 visual-style §3 色板 token 全量替换（`--bg #F4F6F9`、`--panel #FFFFFF`、`--accent #2F6FED` 等）；顶栏 52 px、时间线 108 px、列宽 214/60/1fr/276 与原型一致；正文对比度 >4.5:1 |
| S4-02 场景投影、光照、层序、阴影 | ✅ 统一主光源阴影（左上、偏移 +6/+10、模糊 8、透明度 0.12）；绘制层序按 visual-style §4 重构为 台面→设备→容器→液体→高光→标签→特效→提示，选中（蓝虚线+外发光）与悬停（描边加深）统一在提示层画；深度排序同层按 y；层序可用 `onLayer` 回调断言（TC-RENDER-001，3 条单测） |
| S4-03 容器几何库 | ✅ 新建 `domain/dimensions.ts`（多宁/Corning 真实尺寸 + 1 mm = 0.75 px）与 `canvas/geometry.ts`（mm→px、体积→液面高度查表）；6 种摇瓶（125/250/500/1000/3000/5000 mL）按真实比例绘制，125:5000 高度比 1:2.2308（误差 0.04%）；离心管 17×120 mm、培养皿 90 mm、96 孔板 ANSI 尺寸、GL45 库存瓶按瓶装量匹配；液面高度走分段几何查表（下粗上细，非线性），25→50 mL 断言 h25/h50 < 0.5（圆柱为 0.5） |
| S4-04 液体表现 | ✅ 液面椭圆（高宽比 0.6）+ 弯月面亮线 + 远侧淡线；无色液体四件套（液面、弯月面、瓶底折射、边缘 1 px 描边，TC-VIS-008 前提）；晃动改为绕底部中心 ±2.6°、560 ms 交替、停止后 2 s 阻尼到 0；气泡直径 2–6 px、2–4 s 上浮；沉淀绘制能力（粒子下落 2.5 s + 落底积层）；混色沿用 OKLab（已有单测） |
| S4-05 设备外观 | ✅ 摇床浅色外壳 + 深色面板读数（rpm/℃）+ 状态灯呼吸 1.2 s（运行中/待机配文字，不只靠颜色）+ 平台往复（基准 420 ms、幅度 ±5 px、随转速加快）；离心机浅色化 + 转子旋转；培养箱/超净台/显微镜统一浅色外壳 |
| S4-06 封口、标签、弃去区、槽位高亮 | ✅ 立体透气盖（圆柱盖体+侧壁竖纹+顶部内凹滤膜盘 3×3 微孔+中心透气孔，结构沿用第 1 步已确认的 spike，投影比例随 visual-style §2 用 0.6；盖高按颈径 12–32 mm、盖径 1.12 倍颈径）；封口时标签上移 10 px 避免与盖重叠（TC-VIS-009）；弃去区改 danger 色（浅底可辨）；槽位高亮为 accent 蓝（S4-02 提示层） |
| S4-07 规则表现动画库 | ✅ 重写 `canvas/effects.ts`：11 种表现（noChange/colorChange/turbidity/precipitate/bubbles/mist/temperatureHint/volumeChange/addComponent/consumeComponent/text）的状态机与参数校验（data-formats §3.4 同构）；同类表现覆盖、durationSec=0 持续/>0 过期回原状；绘制端接入变色渐变（OKLab 混色按进度）、浑浊白色叠加、效果气泡 3/8/16、雾气上升、温度提示（hot 水汽/cold 结霜）、容器上方文字提示（淡入淡出）。**规则引擎匹配与写入状态是第 6 步**，本步只交付表现库与绘制 |
| S4-08 基线、性能、报告 | ✅ V-01～V-10 十张基线截图产出（`docs/design/baselines/`，1600×900、Chromium、deviceScaleFactor=1）；TC-PERF-001 通过；本报告与 tag |

---

## 2. 主要代码改动

| 文件 | 作用 |
|---|---|
| `src/styles.css` | 浅色色板 token、面板/顶栏/时间线/弹层全量换肤（S4-01） |
| `src/canvas/palette.ts` | `DrawLayer` 层类型、`applyShadow`/`clearShadow` 统一光照、选中/悬停分离（S4-02） |
| `src/canvas/render.ts` | 绘制层序重构（设备→容器→标签→提示）、浅色台面/弃去区/取用点、`onLayer` 回调、标签避让封口（S4-01/02/06） |
| `src/domain/dimensions.ts`（新） | 器材真实尺寸（mm）与 `SCALE = 0.75`：6 摇瓶含内壁控制点、GL45、离心管/皿/孔板（S4-03） |
| `src/canvas/geometry.ts`（新） | 容器几何库：mm→px、`liquidHeightPx`（分段几何查表+容量校准）、`innerDiameterMm`、`itemSizePx`（绘制与命中同源）（S4-03） |
| `src/canvas/drawItems.ts` | 摇瓶按真实几何重绘（斜肩+双壁+液面椭圆+弯月面）、离心管/皿/库存瓶/孔板真实尺寸、立体透气盖、沉淀/浑浊/变色/雾气/温度/文字表现接入、设备浅色化与动画、移液枪量程标签（S4-03～07） |
| `src/canvas/effects.ts`（重写） | 11 种规则表现的视图状态机与参数校验（S4-07） |
| `src/data/items.ts` | 补 4 种摇瓶（flask-125/1000/3000/5000），凑齐 spec US-01 的 6 种规格 |
| `src/domain/layout.ts` | 摇床设备框 190×108 → 190×160（2×2 槽位行距容纳 125 mL 瓶不重叠；真实外形留第 5 步） |
| `src/App.tsx` | `__labTest` 增加基线搭景钩子（addLiquid/toggleSeal/label/loadDevice/startDevice/findAll，仅 DEV） |
| `src/components/LabCanvas.tsx` | `window.__frameTimes` 帧耗时采样钩子（测试端启用才记录，TC-PERF-001） |
| `tests/e2e/baselines.spec.ts`（新） | V-01～V-10 基线场景搭建与截图 |
| `tests/e2e/performance.spec.ts` | 新增 TC-PERF-001 |
| `tests/unit/*`（新 5 个） | renderLayers（TC-RENDER-001）、containerGeometry（TC-RENDER-002/TC-VIS-004）、liquidRender（TC-RENDER-003）、sealLabel（TC-RENDER-005/TC-VIS-009）、effects（表现库） |
| `tests/domain/contentPack.test.ts` | 摇瓶数量断言 2→6（行为按 spec US-01 变更） |
| `tests/unit/layout.test.ts` | 摇床框高度断言 108→160（尺寸变更同步） |

共享契约（领域类型、命令、存档格式）未改；`docs/spec/**` 未改。

---

## 3. 测试结果

| 项 | 结果 |
|---|---|
| `npm run typecheck` | 通过（0 错误） |
| `npm test` | 28 个测试文件、**186 条**全部通过（新增 33 条） |
| `npm run test:e2e` | **35 条**全部通过（含基线 10 条、TC-PERF-001、剧本一回归） |
| `npm run build` | 通过（dist 278.87 kB / gzip 89.67 kB） |
| TC-RENDER-001 层序 | 通过：台面→设备→容器→液体→高光→标签→提示 |
| TC-RENDER-002 液面几何 | 通过：25→50 mL 升高且非线性（h25/h50 = 0.48 < 0.5）；同体积 125 比 5000 液面高 |
| TC-RENDER-003 混色/无色 | 通过：有色与无色液体均有液面椭圆与 ≥5 次描边；空瓶不画液面 |
| TC-RENDER-004 摇床运行 | 通过：平台往复、面板读数、状态灯呼吸（e2e + V-06 基线） |
| TC-RENDER-005 封口/标签 | 通过：封口比开盖多出盖体 ellipse；标签底 < 盖顶不遮挡 |
| TC-VIS-004 真实比例 | 通过：125:5000 = 1:2.2308（误差 0.04% < 2%） |
| TC-PERF-001 性能 | **通过**：50 实例 + 1 台运行摇床，5 s 采样 301 帧，**avg 1.09 ms、p95 1.50 ms、max 6.00 ms**（预算 16 ms） |
| TC-E2E-001 剧本一 | 通过（回归） |
| 表现库校验 | 通过：11 种合法表现全部通过 `validateEffect`，非法参数全部被指出 |

新增/修改测试文件：`tests/unit/renderLayers.test.ts`、`containerGeometry.test.ts`、`liquidRender.test.ts`、`sealLabel.test.ts`、`effects.test.ts`、`tests/e2e/baselines.spec.ts`；`performance.spec.ts`、`layout.test.ts`、`contentPack.test.ts` 更新。

---

## 4. 视觉基线 V-01～V-10（待用户确认）

存放：`docs/design/baselines/`，命名 `v1-<场景>-1600x900.png`，视口 1600×900、Chromium、deviceScaleFactor=1。

| 编号 | 文件 | 检查点 |
|---|---|---|
| V-01 | `v1-v01-empty-250-1600x900.png` | 玻璃轮廓、瓶口、刻度、阴影 |
| V-02 | `v1-v02-half-250-1600x900.png` | 液面高度、弯月面、颜色（125 mL/250 mL） |
| V-03 | `v1-v03-mix-green-1600x900.png` | 黄+蓝 1:1 混合偏绿，不是任一原色 |
| V-04 | `v1-v04-vent-cap-1600x900.png` | 立体透气盖可见、不遮标签 |
| V-05 | `v1-v05-label-1600x900.png` | 标签「实验组 1」文字清晰、随容器 |
| V-06 | `v1-v06-shaking-3x125-1600x900.png` | 摇床运行 3 瓶：平台、液体、面板读数、状态灯（动画中的一帧） |
| V-07 | `v1-v07-used-tip-1600x900.png` | 枪头排空后无液体色、「使用中」提示、变暗外观 |
| V-08 | `v1-v08-colorless-1600x900.png` | 无色液体在浅色台面：液面与轮廓可辨 |
| V-09 | `v1-v09-proportion-1600x900.png` | 125 与 5000 mL 并排，高度比 1:2.23 |
| V-10 | `v1-v10-tools-1600x900.png` | 3 支移液枪（量程标签）+ 枪头盒，比例合理 |

比对规则（visual-style §8）：静态场景像素差异 <0.1%、抗锯齿 <0.5%；V-06 为运行中动画，逐帧会不同，评审看的是「要素齐全」；基线更新须经用户确认并在本报告写明原因。

---

## 5. 已知限制

1. **设备外形仍为示意尺寸**：摇床框 190×208 px（上部 160 px 槽位区 + 底部 48 px 主机条，见「布局修订」），并非真实外形 540×720 mm；真实槽位 230 mm、摇板 480×480 mm 同样未落地。原因是设备框与 e2e 槽位坐标、`EQUIPMENT_BOX` 强耦合，且出口条件（spec 8.6/TC-RENDER-004）只要求平台/面板/状态灯外观。**建议第 5 步内容包化设备定义时一并替换**（尺寸已在 `equipment-dimensions.md` 备好）。
2. **摇瓶几何双轨**：画布渲染用 `canvas/geometry.ts` 的真实分段几何；领域过渡包 `transitionalPack.ts` 仍是圆柱近似（只影响领域层液面测试，运行时绘制不走它）。第 5 步正式内容包应把真实 `segments` 写进容器定义，画布改为读内容包。
3. **4 种新摇瓶硬编码在 `items.ts`**：flask-125/1000/3000/5000 目前是代码条目，第 5 步内容包 JSON 化时迁出。
4. **旧面板「加液」仍是 `legacy-panel` 兼容路径**，按 spec 3.4 第 5 步再换正式面板转移（本步未碰）。
5. **规则引擎未接线**：`effects.ts` 提供表现状态机与校验，但「匹配规则→把表现写进动作/状态→时间线标注」是第 6 步；TC-RULE-006～010 的完整触发测试也在第 6 步（本步必做清单只含 RENDER/VIS/PERF/E2E）。
6. **录制字幕逐条编辑、停留时间**属收尾阶段（第 7 步），本步未碰。
7. V-06 基线是动画中的一帧，重拍会有像素差异（预期行为，评审看要素）。

---

## 6. 用户需要检查

- [ ] 打开应用，整体是浅色界面：白面板、浅灰蓝底、蓝色主按钮；正文清楚不刺眼。
- [ ] 逐张看 `docs/design/baselines/` 的 V-01～V-10（文件名见第 4 节表），重点：
  - [ ] **V-06**：摇床上 3 个 125 mL 瓶是否都看清、面板 180 rpm/37℃、「运行中」绿灯；
  - [ ] **V-09**：125 与 5000 并排，5000 是否约为 125 的 2.23 倍高；
  - [ ] **V-04**：透气盖是否有立体感（竖纹、顶盘、气孔）、不压住标签；
  - [ ] **V-08**：无色水在浅色台面上液面是否可辨；
  - [ ] **V-03**：混色是否偏绿而非灰。
- [ ] 跑一遍剧本一（配培养基并上摇床），确认第 3 步的操作在浅色界面下都还好用。
- [ ] 放一个摇瓶进摇床启动：看平台往复、状态灯呼吸、（装了液体的）液面晃动与气泡。
- [ ] 给摇瓶封口再贴标签：盖子立体、标签在盖上方不重叠。
- [ ] 确认后我打 tag `step4-visual`；若某张基线要改，指出编号，我改完重拍再请您确认。

---

## 7. 下一步

第 4 步完成（待基线确认后 tag `step4-visual`）。下一步按 `docs/plan/coding-runbook.md` 的**窗口 5** 进入第 5 步「内容与配置」：内容包 JSON 化（含真实容器几何与设备尺寸落地）、试剂编辑器、器材库界面、方案与内容包导入导出；出口是「新增一种试剂和一种摇瓶规格只改配置」。

---

## 8. Handoff（一页，供第 5 步 brief 使用）

**① 完成项（第 4 步，tag `step4-visual`）**

- 浅色主题全量落地（色板 token 见 `visual-style.md` §3，`styles.css` 为准）；2.5D 层序/统一光照/选中悬停按 `visual-style.md` §2/§4 重构（`render.ts` + `onLayer` 可断言）。
- 容器几何库：`domain/dimensions.ts`（真实 mm 尺寸 + `SCALE=0.75`）、`canvas/geometry.ts`（mm→px、体积→液面分段查表、`itemSizePx` 绘制与命中同源）。6 种摇瓶真实比例，125:5000 = 1:2.2308。
- 液体表现：液面椭圆 0.6、弯月面、无色四件套、±2.6° 晃动+2 s 阻尼、气泡 2–6 px、沉淀绘制。
- 设备外观：摇床浅色+面板读数+状态灯呼吸+平台往复；离心机/培养箱/超净台/显微镜浅色化。摇床框 190×**208** = 上部 160 px 槽位区（2×2）+ 底部 48 px 独立主机条（状态灯/面板），前排瓶子不遮挡主机（`layout.ts` 的 `SLOT_AREA` 控制槽位区高度）。台面为**一整块**（外壳 #DDE4EB 内嵌台面 #C9D2DC，不分顶板/前脸两层）；静态槽位虚线画在设备之后、容器之前，瓶子可自然盖住虚线（摆放重叠）。
- 封口/标签：立体透气盖（spike 结构 + 0.6 投影）；封口时标签自动上移不遮挡。
- 表现库：`canvas/effects.ts` 11 种表现状态机 + `validateEffect`（与 data-formats §3.4 同构），绘制端已接入。
- 基线 V-01～V-10 在 `docs/design/baselines/`（1600×900）。

**② 测试结果**

typecheck 0 错误；单元 28 文件 186 条全过；e2e 35 条全过；`npm run build` 通过。性能 TC-PERF-001（50 实例 + 运行摇床）：avg 1.09 ms、p95 1.50 ms、max 6.00 ms（预算 16 ms）。详见第 3 节。

**③ 未完成项（移交第 5 步，详见第 5 节已知限制）**

1. **内容包 JSON 化时落地两件硬数据**：① 真实容器几何 segments（替换 `transitionalPack.ts` 的圆柱近似，画布 `canvas/geometry.ts` 改为读内容包）；② 设备真实尺寸（摇床 540×720×525 mm、槽位 230 mm，数据在 `equipment-dimensions.md` §3，改 `EQUIPMENT_BOX` + `drawShaker` + 同步 e2e 槽位坐标与 `layout.test.ts` 断言）。
2. **4 种新摇瓶（flask-125/1000/3000/5000）现硬编码在 `src/data/items.ts`**，迁到内容包 JSON。
3. 旧面板 `legacy-panel` 加液路径替换为正式面板转移（spec 3.4 第 5 步项）。
4. 规则引擎接线（匹配→写表现→时间线标注）与 TC-RULE-006～010 完整触发测试 = **第 6 步**。
5. 录制字幕/停留时间 = 第 7 步。
6. 改渲染后重拍受影响的基线并在报告写明原因（比对规则 `visual-style.md` §8）。

**④ 下一步**

按 `docs/plan/coding-runbook.md` **窗口 5** 进入第 5 步「内容与配置」：内容包 JSON 化、试剂编辑器（名称/颜色/瓶装量）、器材库界面、方案与内容包导入导出；出口 =「新增一种试剂和一种摇瓶规格只改配置」。`__labTest` 的 `addLiquid/toggleSeal/label/loadDevice/...` 钩子可复用于第 5、6 步搭景测试（仅 DEV 注册）。

**不要重复读**：spec 全文、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`、step-1/2/3 报告。按 `spec-index.md` 锚点按需读；第 5 步重点锚点：6.5 配置与扩展、7.3 数据结构、4.4 E1（US-03/07）。
