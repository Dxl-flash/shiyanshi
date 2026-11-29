# 发布说明 · v1.0.0-rc

**日期**：2026-11-30  
**基线**：`step6-rules` → **本候选**：`v1.0.0-rc`  
**性质**：release candidate（收尾步出口：spec 第 8 节测试清单全过）

---

## 这是什么

面向**生物实验教学演示**的纯前端模拟器：拟真操作 + 时间线回放 + 方案导入导出 + **带字幕的教学视频导出**。不内置真实反应，反应规则由你写配置文件扩展。

## 功能一览

| 能力 | 说明 |
|---|---|
| 拟真操作 | 拖放、移液、倾倒、开合盖、贴标、设备启停；场景手势与面板双路径一致 |
| 时间线 | 逐步记录、跳转、回放、删除/恢复、从这里继续；失效步骤可辨 |
| 方案存档 | 导出/导入 `.lab.json`；旧版 v1 自动迁移；损坏存档降级不白屏 |
| 教学视频 | WebM 导出；字幕可逐条改（时间线菜单「编辑字幕」）；每步停留可调（默认 2 s）；已删除步骤不录 |
| 内容扩展 | 器材/试剂只改 `content/content-pack.json`；界面可建自定义试剂 |
| 规则扩展 | 站点 `rules/rules.json`：7 种触发操作、11 种画面表现；指南见 `docs/rules/rules-guide.md` |
| 可访问性 | 正文对比度 ≥4.5:1；器材库键盘回车放置；焦点可见；状态带文字不只靠颜色 |

## 已知边界

- **不仿真时间**：无倒计时、无自动完成；「等待说明」只是文字步骤（D-09）。离心机 `minutes` 仅展示。
- **不内置真实反应**：出厂 `rules.json` 为空；示例规则均为假想。
- **数据在浏览器本地**：清缓存会丢；请用「导出方案」备份。无账号、无云同步。
- **视频导出**：推荐 Chrome/Edge，格式 WebM；分辨率跟随画布。
- **首版范围**：96 孔板整板单腔；培养箱等仅兼容重放；无设置界面（约束改 `config/app.json`）。
- **Vite 警告**：`public/` 目录 JSON 被 import 作测试默认值（build/e2e 均通过），运行时以 fetch 站点文件为准。

## 规则与配置文件路径（线上）

| 用途 | 线上路径 | 开发路径 |
|---|---|---|
| 反应规则 | `rules/rules.json` | `public/rules/rules.json` |
| 内容包 | `content/content-pack.json` | `public/content/content-pack.json` |
| 全局配置 | `config/app.json` | `public/config/app.json` |
| 编写指南 | — | `docs/rules/rules-guide.md` |
| 规则示例 | — | `docs/rules/example-rules.json` |

热更新：替换上述 JSON 后**刷新页面**即可，无需重新构建应用（见 `docs/deploy/README.md` §5）。

## 测试摘要（本候选）

- typecheck：0 错
- 单元/属性/组件：**249** 通过（含 PERF-002、VIDEO 时间轴、MIG 夹具、对比度）
- e2e：**49** 通过（含剧本一/三/四、PERF-001、VIDEO、ACC、视觉基线 V-01～V-10）
- 生产构建：成功 → `dist/`

详见 `docs/test/reports/step-7.md`。

## 升级自 step6

- 无存档格式变更（仍为 `formatVersion: 2`）。
- 新增：字幕覆盖编辑、录制停留选项、可访问性焦点与对比度、迁移夹具与第 7 步测试。
- `data-formats` §1.6 补充离心机 `minutes` 为展示参数的说明（方案 B，不改结构）。
