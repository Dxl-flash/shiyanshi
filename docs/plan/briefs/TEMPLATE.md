# Step <N> Brief 模板

> 复制本模板到 `step-<N>.md`，填完后作为新窗口的**唯一必读文档**（约 2–4 页，1–2 万 token）。
>
> 原则：**只写导航和约束，不复制 spec 内容**。需要细节时按 `spec-index.md` 的行号去读对应章节。

---

- **步骤名称**：
- **基线 tag**：
- **目标 tag**：
- **依赖**：（上一步 tag / 原型 / 待定项）

## 1. 出口条件（3–5 条，验收用）

1.
2.
3.

## 2. 必读（按需，禁止整份读）

| 文档 | 用 Grep 定位 | 读多少 |
|---|---|---|
| spec <章节号> | `^### <标题>` | 100–200 行 |
| spec-index.md | — | 全文（1 页，就是导航） |

**禁止整份读**：`lab-simulator-spec.md`、`data-formats.md`、`test-cases.md`、`implementation-plan.md`、`coding-runbook.md`。

## 3. 相关测试用例（只做这些 ID）

- 单元：`TC-XXX-001`、`TC-XXX-002`
- 渲染/视觉：`TC-RENDER-00X`、`TC-VIS-00X`
- 端到端：`TC-E2E-00X`

> 用 `Grep "TC-XXX-001"` 从 `test-cases.md` 抽取，不整读。

## 4. 文件边界

| 允许改 | 不许碰（除非先改 spec） |
|---|---|
| `src/canvas/**` | `src/engine/**` 的命令/存档契约 |
| `src/styles.css` | `docs/spec/**` |

## 5. 上一步交接（handoff）

- 完成了：
- 冻结/变更的接口：
- 已知问题：
- **不要重复读**：

## 6. 交付物

- [ ] 代码 + 测试
- [ ] `docs/test/reports/step-<N>.md`
- [ ] commit（信息带 `step<N>`）
- [ ] tag `<目标 tag>`
- [ ] 一页 handoff（写进报告末尾）
- [ ] **按本模板生成 `step-<N+1>.md`**（用本步 handoff + `spec-index.md` 行号；禁止整份读 spec）

## 7. 风险与提示

-
