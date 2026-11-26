# 第 2 步内核重构报告

| 项 | 内容 |
|---|---|
| 日期 | 2026-11-26 |
| 分支 / 提交 | `main`；第 2 步提交 `96aef3a`，tag `step2-core` 指向它；窗口 2 两页原型提交 `b7ead34` |
| 环境 | Windows 11；Node v24.15.0；Vite 5.4.21；Vitest 2.1.9；Playwright 1.65.1 + Chromium |
| 结论 | **通过**：现有旧界面功能全部可用；新领域层、命令、状态机、存档 v2 与旧存档迁移完成；单元测试 124 条、端到端 13 条全部通过 |

---

## 0. 交付核对（2026-11-26）

| 交付项 | 结果 |
|---|---|
| 代码 + 测试 + `docs/test/reports/step-2.md` | ✅ 代码在 `src/domain/`、`src/engine/store.ts` 等；测试在 `tests/domain/`、`tests/e2e/legacy-flow.spec.ts`；本报告已入库 |
| 一个 commit，信息带 `step2` | ✅ `96aef3a feat: 完成第 2 步内核重构（step2）` |
| tag `step2-core` | ✅ 指向 `96aef3a`；当前 HEAD 是窗口 2 的 `b7ead34`，工作区干净 |
| 中文交付说明 | ✅ 本报告第 2、5、6、8 节；对话中另给了一份简要说明 |

> 窗口 2 的两页原型是第 2 步之后的独立提交 `b7ead34`，不属于 `step2-core` 标签本身；打开第 3 步窗口时从当前 HEAD 开始即可，原型文件都在。

## 1. 已完成内容

| 任务 | 结果 |
|---|---|
| S2-01 修 3 处缺陷 | ✅ mL/μL 统一、校验只在命令层做一次、弃去设备时容器回到台面 |
| S2-02 Part C 特征测试 | ✅ 17 条特征场景覆盖 TC-CHAR 的主要行为；3 处允许变化单独验证 |
| S2-03 量纲与单位 | ✅ `src/domain/units.ts`：μL 存储、显示格式化、0.001 μL 容差、非法输入拒绝 |
| S2-04 领域实体与内容包 | ✅ 定义/实例、容器几何、封口、设备、工具；过渡内容包覆盖 v0.1 全部器材 |
| S2-05 命令层 | ✅ `executeCommand` 统一校验 BR-01～BR-20 中第 2 步需要的部分，产出动作与事件 |
| S2-06 状态机 | ✅ 设备装入/启动/停止/取出；一次性工具派生状态；封口、位置 |
| S2-07 步骤管理 | ✅ 重放、删除/恢复、失效标记；拖动和滑块一次手势一条记录；余液排入弃去区 |
| S2-08 存储与迁移 | ✅ 存储适配器、存档 v2、旧 localStorage 与旧 `.json` 迁移、损坏降级 |
| S2-09 规则骨架与事件总线 | ✅ 规则文件加载/校验骨架、空规则集、事件总线、`public/rules/rules.json` |
| S2-10 旧界面切新入口 | ✅ 放置/移动/加液/设参/盖盖/等待/观察/弃去/撤销重做/导入导出/录制全部走新状态仓；界面仍为深色 |
| S2-11 新旧引擎对照 | ✅ 合法操作与 v0.1 结果一致（体积换算成 μL 后逐项对比） |
| S2-12 报告与 tag | ✅ 本报告；tag `step2-core` |

---

## 2. 3 处允许修复的缺陷

| 缺陷 | 修复方式 | 证据 |
|---|---|---|
| mL/μL 混用 | 领域层内部一律 μL；旧界面显示统一用 `formatVolume`；旧存档迁移时 ×1000 | `tests/domain/units.test.ts`、`tests/domain/archive.test.ts` |
| 校验分散、静默截断 | `src/domain/validation.ts` 是唯一校验入口；面板不再预检，拒绝原因由命令层返回 | `tests/domain/commands.test.ts`、`tests/domain/part-c.test.ts` |
| 弃去设备时容器一起消失 | `DISCARD` 设备时把槽内容器放回台面确定性空位（BR-07） | `TC-CHAR-004`、`tests/domain/store.test.ts` |

---

## 3. 新领域层

| 文件 | 职责 |
|---|---|
| `src/domain/units.ts` | μL、显示格式、容差、输入解析 |
| `src/domain/types.ts` | 内容包、实例、动作、命令、事件、配置类型 |
| `src/domain/contentPack.ts` | 内容包加载/校验/索引 |
| `src/domain/transitionalPack.ts` | 第 2 步过渡内容包（D-69），覆盖 v0.1 的 20 个条目 |
| `src/domain/geometry.ts` | 体积 ↔ 液面高度、查表、校准 |
| `src/domain/color.ts` | OKLab 按体积加权混色 |
| `src/domain/state.ts` | 初始状态、实例查找、确定性空位 |
| `src/domain/validation.ts` | 命令层唯一校验（BR-04/05/09/11/13/14 等） |
| `src/domain/commands.ts` | 命令执行、动作生成、事件 |
| `src/domain/replay.ts` | 动作重放、失效标记、容量/守恒处理 |
| `src/domain/oneTime.ts` | 一次性工具/滤器的派生状态 |
| `src/domain/steps.ts` | 删除/恢复/从这里继续的纯函数 |
| `src/domain/events.ts` | 事件类型与事件总线 |
| `src/domain/rules.ts` | 规则文件加载/校验、空规则集、URL 加载骨架 |
| `src/domain/archive.ts` | 存档 v2 创建/序列化/解析 |
| `src/domain/migrate.ts` | 旧 v1 动作迁移 |
| `src/domain/storage.ts` | 存储适配器接口与 localStorage/内存实现 |

旧引擎 `src/engine/actions.ts`、`src/engine/rules.ts` 已删除；旧界面通过 `src/engine/store.ts` 调用新命令层。

---

## 4. 存档 v2 与旧存档迁移

- 新存档：`formatVersion: 2`，包含方案名、创建/修改时间、内容包与规则集版本、两个配置、自定义试剂、动作序列、字幕覆盖、光标位置。
- 新导出扩展名 `.lab.json`；旧 `.json` 仍可导入。
- 旧 localStorage 键 `biolab-session-v1` 自动读取并迁移到 `biolab-archive-v2`。
- 旧动作迁移：
  - 体积 mL → μL（×1000）。
  - 旧加液 → `ADD_LIQUID`，`toolId: "legacy-panel"`，缺少库存瓶时插入一条 `PLACE`（开口）。
  - 旧 `CAP` → `OPEN`/`CLOSE`；旧 `WAIT` → `WAIT_NOTE`；旧 `OBSERVE` 文本写入 `payload.text`。
  - 旧震荡/离心 → `LOAD_DEVICE` / `START_DEVICE` / `STOP_DEVICE`；换设备时补 `UNLOAD_DEVICE`；孵育 → 等待说明。
  - 无法转换的步骤保留为 `UNSUPPORTED`，重放时标失效，不丢数据。
- 损坏存档降级为空实验台并提示，不白屏。

---

## 5. 旧界面的行为保持不变

| 旧操作 | 第 2 步的状态 |
|---|---|
| 放置、移动 | 正常；一次拖动只记一条 |
| 面板加液 | 正常；不要求先放试剂瓶、不消耗枪头（D-65） |
| 盖盖 / 开盖 | 正常；默认螺旋盖，沿用上次类型 |
| 参数滑块 | 正常；拖动过程不记，松手才记一条 |
| 等待、观察 | 正常；时间线文案保持旧风格 |
| 弃去 | 正常；弃去设备时容器回台面（允许的缺陷修复） |
| 撤销/重做/跳转/清空 | 正常 |
| 导出/导入 | 正常；新 `.lab.json`，旧 `.json` 可导入 |
| 录制教学视频 | 正常；改用固定每步节奏，避免旧版时间重复累计 |
| 震荡/离心/孵育按钮 | 按 D-66 继续走旧兼容动作，一次点击一条记录；第 3 步再切到槽位 |
| 界面颜色 | 仍是深色，没有提前做第 4 步 |

**已知差异（均在允许或已记录范围内）：**

1. 超容量默认按「只转可容纳部分」处理并提示；旧界面以前是直接拒绝。这是 spec D-23 的默认策略，属于校验统一的一部分。
2. 旧设备按钮仍是兼容动作；新设备状态机已实现并用新命令测试，但旧界面暂时不产生 `START_DEVICE`/`STOP_DEVICE`。
3. 规则引擎只搭骨架，规则文件为空；真正的匹配与表现执行在第 6 步。
4. 时间线「删除/恢复/失效」的界面菜单在第 3 步；第 2 步已完成领域层与状态仓方法。
5. 过渡内容包是代码里的临时数据（D-69），第 5 步换成 `content/content-pack.json`。
6. 录制字幕逐条编辑、停留时间配置在收尾阶段；第 2 步保持能录、能出字幕。
7. 第 1 步的两张技术验证截图在跑端到端时会被重新生成；本次已还原，未作为第 2 步改动提交。

---

## 6. 测试结果

| 项 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm test` | 18 个测试文件、**124 条**全部通过 |
| `npm run test:e2e` | **13 条**全部通过（10 条第 1 步 + 3 条旧界面流程） |
| `npm run build` | 通过（60 个模块） |
| 旧界面流程 | 放置 → 加液 → 盖盖 → 等待 → 观察 → 震荡 → 撤销/重做，全部通过 |
| 拖动事务 | 拖动 6 段只增加 1 条；撤销回到 1/2，重做回到 2/2 |
| 参数滑块 | 一次拖动只增加 1 条 |
| 录制性能 | 仍约 60 FPS，p95 16.7 ms（第 1 步性能用例） |

新增测试文件：

- `tests/domain/units.test.ts`
- `tests/domain/color.test.ts`
- `tests/domain/geometry.test.ts`
- `tests/domain/contentPack.test.ts`
- `tests/domain/part-c.test.ts`
- `tests/domain/commands.test.ts`
- `tests/domain/steps.test.ts`
- `tests/domain/archive.test.ts`
- `tests/domain/store.test.ts`
- `tests/domain/legacy-comparison.test.ts`
- `tests/domain/rules.test.ts`
- `tests/domain/events.test.ts`
- `tests/domain/config.test.ts`
- `tests/e2e/legacy-flow.spec.ts`

---

## 7. 怎么自己看

```bash
npm run dev
```

浏览器打开终端提示的地址（默认 `http://localhost:5173`）。

1. 双击器材库的「摇瓶」，在台面上点一下。
2. 在右侧属性面板选试剂、填 10 mL，点「加入」；时间线出现「加 10 mL …」。
3. 点「盖盖」「等待秒」「记录」，确认时间线各增加一条。
4. 双击「摇床」，选中后点「震荡」；确认仍按旧行为自动抓第一个容器。
5. 拖动摇瓶、拖参数滑块，确认一次拖动只增加一条记录。
6. 点「撤销」「重做」，确认光标位置变化。
7. 点「导出方案」，得到 `.lab.json`；再导入，台面/时间线应一致。
8. 如果浏览器里还留着旧版实验，刷新后应自动迁移，并弹出提示。

---

## 8. 用户需要检查

- [ ] 旧界面的放置、加液、盖盖、等待、观察、震荡、撤销/重做、导入导出、录制都还能用。
- [ ] 界面仍是深色，没有提前变成第 4 步的浅色。
- [ ] 一次拖动/一次滑块只增加一条记录。
- [ ] 弃去摇床后，里面的摇瓶回到台面。
- [ ] 旧 `.json` 方案能导入；新导出是 `.lab.json`。
- [ ] tag 是 `step2-core`，工作区干净。

---

## 9. 下一步

第 2 步完成，tag `step2-core`（`96aef3a`）。窗口 2 的两页原型已完成并提交（`b7ead34`）：

1. `docs/prototype/pipette-flow.html`：spec 5.4 流程 A 的 7 个状态。
2. `docs/prototype/timeline-delete.html`：时间线悬停菜单、删除、恢复、失效、从这里继续。

两页经用户确认后，按 `docs/plan/coding-runbook.md` 的**窗口 3** 进入第 3 步「可视化操作」；第 3 步开工前请以当前 HEAD（含两页原型）为基线。
