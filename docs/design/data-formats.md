# 数据格式规范

> 依据：spec **v1.17** 第 3.4、6.1、6.6、7.1、7.3、7.5、7.6 节（含 v1.1 D-77～D-85、D-35 修订）。
>
> 性质：**下位规范**。只定义字段名、类型、单位、文件位置、版本和加载失败行为；业务规则、用户故事、验收标准以 spec 为准。与 spec 冲突时以 spec 为准。

适用阶段：编码第 0、1、2、5、6 步；**v1.1（plan 第 13 节）**；测试夹具；部署时的配置维护。

---

## 0. 通用约定

| 项 | 约定 |
|---|---|
| 编码 | UTF-8，无 BOM；JSON 不允许注释和尾逗号 |
| 体积 | 内部一律 **μL**，JSON 中为数字；比较容差 0.001 μL；显示规则见 spec BR-03 |
| 长度 | 毫米（mm），只用于几何和视觉，不参与体积计算以外的业务 |
| 标识 | ASCII kebab-case，`[a-z0-9-]+`，同一文件内唯一；规则里引用标识时区分大小写 |
| 时间 | ISO 8601 带时区，例如 `2026-11-26T10:30:00+08:00` |
| 版本 | `formatVersion` 为整数，从 1 开始；`packVersion` 用语义化版本；`ruleSetVersion` 用可排序字符串 |
| 未知字段 | 读取时忽略，不报错；写入时不保留 |
| 缺失必填字段 | 校验失败，按本文和 BR-20 处理 |
| 随机性 | 所有配置和规则必须确定性，不提供随机效果 |

### 0.1 文件位置

| 文件 | 开发时 | 部署后 | 更新方式 |
|---|---|---|---|
| 内容包 | `public/content/content-pack.json` | `/content/content-pack.json` | 替换文件 + 刷新页面，不重新构建 |
| 规则文件 | `public/rules/rules.json` | `/rules/rules.json` | **出厂默认**；界面保存后本地覆盖优先（v1.1，D-77） |
| 全局配置 | `public/config/app.json` | `/config/app.json` | 编辑文件 + 刷新页面；`recording.holdSec` 作录制弹窗默认（US-64） |
| 方案导出 | `*.lab.json` | 同左 | 顶栏「导出方案」 |
| 旧方案 | `*.json` | 同左 | 兼容导入，迁移到新格式 |
| **用户规则（v1.1）** | `localStorage["biolab-rules-user-v1"]` | 同左 | 界面保存写入；恢复默认删除键 |
| **库本地覆盖（v1.1）** | `localStorage["biolab-library-v1"]` | 同左 | 删除内置 / 新建耗材写入 |

> 站点文件路径由 spec D-61 固定。localStorage 两键见 spec 7.3「v1.1 浏览器本地键」；**不进方案导出文件**。

### 0.2 加载顺序

1. 读取全局配置 `config/app.json`（失败用内置默认值并提示）。
2. 读取内容包 `content/content-pack.json`，再叠加 `biolab-library-v1`（删内置 + 自定义新增，BR-21）得到**有效库**（失败进入只读错误页，列出缺失/错误项）。
3. 读取当前存档（本地存储或导入文件），做版本迁移。
4. **规则**：若 `biolab-rules-user-v1` 可解析则用它，否则读 `rules/rules.json`（BR-22）；用「有效库/内容包 + 当前存档的自定义试剂」校验（见 3.4）。
5. 进入实验台。

这个顺序保证：规则可以引用存档里的自定义试剂；打开不同存档时会重新校验规则；本地规则/库覆盖在读文件之后叠加。

---

## 1. 内容包（content pack）

### 1.1 顶层结构

```json
{
  "formatVersion": 1,
  "packId": "default-bio-lab",
  "packVersion": "1.0.0",
  "name": "默认生物实验内容包",
  "reagents": [],
  "containers": [],
  "seals": [],
  "equipment": [],
  "tools": [],
  "consumables": [],
  "consumableBoxes": []
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `formatVersion` | number | 是 | 内容包格式版本，首版为 1 |
| `packId` | string | 是 | 包标识；存档按它找包 |
| `packVersion` | string | 是 | 语义化版本；存档记录它，版本不同时提示 |
| `name` | string | 是 | 展示名称 |
| `reagents` | array | 是 | 试剂模板 |
| `containers` | array | 是 | 容器与库存瓶 |
| `seals` | array | 是 | 封口类型 |
| `equipment` | array | 是 | 设备 |
| `tools` | array | 是 | 取液工具本体 |
| `consumables` | array | 是 | 一次性耗材（枪头、滤器等） |
| `consumableBoxes` | array | 是 | 取用点（枪头盒、移液管盒、滤器盒、注射器托盘） |

### 1.2 试剂模板

```json
{
  "id": "lb-broth",
  "name": "LB 液体培养基",
  "shortName": "LB培养基",
  "color": "#d9c98a",
  "appearance": "clear",
  "bottleVolumeUl": 500000,
  "source": "builtin",
  "desc": "细菌液体培养基，淡黄色澄清"
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | 是 | 试剂标识 |
| `name` / `shortName` | string | 是 | 全名 / 短名；名称字段按可扩展多语言的结构预留，首版只填中文 |
| `color` | string | 是 | `#RRGGBB`；混合颜色由领域层按 OKLab 计算，不存混合结果 |
| `appearance` | enum | 是 | `clear` / `slightlyTurbid` / `turbid` / `viscous`；只影响视觉 |
| `bottleVolumeUl` | number | 是 | 默认瓶装量；只用于展示，库存瓶不计数（BR-14） |
| `bottleSize` | enum | 否（v1.1） | `small` / `medium` / `large`，默认 `medium`；**只影响瓶身绘制尺寸**，不改容量与守恒（US-61、D-82） |
| `source` | enum | 是 | `builtin` / `custom`；内容包里填 `builtin`，自定义试剂由存档保存 |
| `desc` | string | 否 | 说明 |

> 自定义试剂的 `id` 不得与内容包内置试剂冲突。冲突时拒绝保存并提示。

### 1.3 容器与库存瓶

容器用同一套结构描述，`kind` 区分普通容器和库存瓶。

```json
{
  "id": "flask-250",
  "name": "250 mL 三角摇瓶",
  "shortName": "250 mL 摇瓶",
  "kind": "flask",
  "visual": "flask",
  "material": "plastic",
  "capacityUl": 250000,
  "recommendedFillRatio": [0.2, 0.24],
  "defaultSealId": "screw-cap",
  "initialSealState": "open",
  "singleUse": "none",
  "stock": false,
  "geometry": {
    "unit": "mm",
    "segments": [
      { "heightMm": 0, "innerDiameterMm": 80.0 },
      { "heightMm": 106.6, "innerDiameterMm": 37.1 },
      { "heightMm": 136.7, "innerDiameterMm": 31.0 }
    ],
    "mouth": { "heightMm": 136.7, "outerDiameterMm": 34.0 },
    "wallThicknessMm": 1.5,
    "graduationsMl": [50, 100, 150, 200, 250],
    "outer": { "heightMm": 138.2, "baseDiameterMm": 83, "neckDiameterMm": 34 }
  }
}
```

库存瓶示例：

```json
{
  "id": "bottle-lb-500",
  "name": "LB 培养基瓶",
  "shortName": "LB瓶",
  "kind": "stockBottle",
  "visual": "bottle",
  "material": "glass",
  "capacityUl": 500000,
  "recommendedFillRatio": [0.0, 1.0],
  "defaultSealId": "screw-cap",
  "initialSealState": "closed",
  "singleUse": "none",
  "stock": true,
  "reagentId": "lb-broth",
  "geometry": {
    "unit": "mm",
    "segments": [
      { "heightMm": 0, "innerDiameterMm": 82.0 },
      { "heightMm": 176.0, "innerDiameterMm": 82.0 }
    ],
    "mouth": { "heightMm": 176.0, "outerDiameterMm": 86.0 },
    "wallThicknessMm": 2.0,
    "graduationsMl": []
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | 是 | 容器定义标识 |
| `name` / `shortName` | string | 是 | 展示名 |
| `kind` | enum | 是 | `flask` / `tube` / `dish` / `wellplate` / `beaker` / `stockBottle` |
| `visual` | string | 是 | 绘制器注册表的键；见 spec X3 |
| `material` | enum | 是 | `glass` / `plastic` / `metal` |
| `capacityUl` | number | 是 | 标称容量；必须与几何积分结果一致（容差 1%） |
| `recommendedFillRatio` | [number, number] | 是 | 推荐装液比例，0–1，前小后大；默认 0.1–0.2 |
| `defaultSealId` | string | 是 | 默认封口类型；必须存在于 `seals` |
| `initialSealState` | enum | 是 | `open` / `closed`；摇瓶、离心管、培养皿默认 `open`，库存瓶默认 `closed`（D-49） |
| `singleUse` | enum | 是 | `none` / `container`；离心管、培养皿为 `container`，其余首版为 `none` |
| `stock` | boolean | 是 | 是否库存瓶；`true` 时取液不减量（BR-14） |
| `reagentId` | string | 库存瓶必填 | 库存瓶装的是哪种试剂 |
| `geometry` | object | 是 | 内腔几何，见 1.4 |

> 96 孔板首版整板作为单腔容器；它不在一次性 7 类里，`singleUse` 填 `none`。如果以后要把它改成一次性容器，必须同时改 spec 1.3 和这里。

### 1.4 几何

`geometry.segments` 是「高度 → 内径」的控制点表，从底部 0 到瓶口高度，高度严格递增。相邻控制点之间按圆台处理：

```text
V = Σ (π / 12) × (d1² + d1×d2 + d2²) × Δh
```

- 单位是 mm，体积结果是 mm³；1 mL = 1000 mm³。
- 控制点直径是**内径**，不是外径。**视觉内壁 = 外径 − 2×壁厚**；外径只用于绘制比例，见 `docs/design/equipment-dimensions.md`。
- 首版三角摇瓶用三个控制点近似：底部圆台段 + 瓶颈圆柱段。增加控制点可以更精确，不改变格式。
- 加载时对几何做一次数值积分，生成「高度 → 累计体积」查表；求逆用二分。**体积表**（校准后）与 `capacityUl` 的误差必须小于 1%。
- 初始控制点 = 外径 − 2×壁厚；**第 1 步技术验证时按容量校准**：固定高度和瓶口，缩放底部与肩部直径，使**体积表**的积分容量等于标称容量。校准只改体积表，不回写视觉壁厚；渲染层始终用真实内壁（外径 − 2×壁厚）。
- `mouth` 只描述瓶口；`outerDiameterMm` 用于绘制，不参与体积。
- `graduationsMl` 是刻度显示点，不影响体积。

### 1.5 封口

```json
[
  { "id": "screw-cap", "name": "螺旋盖", "visual": "screwCap", "singleUse": false },
  { "id": "silicone-stopper", "name": "硅胶塞", "visual": "siliconeStopper", "singleUse": false },
  { "id": "vent-membrane", "name": "透气膜", "visual": "ventMembrane", "singleUse": true },
  { "id": "sealing-film", "name": "封口膜", "visual": "sealingFilm", "singleUse": true },
  { "id": "aluminum-foil", "name": "铝箔", "visual": "aluminumFoil", "singleUse": true }
]
```

- `singleUse: true` 的封口揭开即作废；重新封口自动取新的一份（耗材不计数，BR-14）。
- 首次封口默认 `screw-cap`；之后沿用上一次的类型（D-43）。

### 1.6 设备与槽位

```json
{
  "id": "shaker",
  "name": "恒温摇床",
  "shortName": "摇床",
  "visual": "shaker",
  "footprintMm": { "width": 510, "depth": 705 },
  "heightMm": 525,
  "slots": [
    { "id": "1", "xMm": 0, "yMm": 0, "widthMm": 220, "depthMm": 220, "accepts": ["flask"] },
    { "id": "2", "xMm": 225, "yMm": 0, "widthMm": 220, "depthMm": 220, "accepts": ["flask"] },
    { "id": "3", "xMm": 0, "yMm": 225, "widthMm": 220, "depthMm": 220, "accepts": ["flask"] },
    { "id": "4", "xMm": 225, "yMm": 225, "widthMm": 220, "depthMm": 220, "accepts": ["flask"] }
  ],
  "params": [
    { "key": "rpm", "label": "转速", "min": 0, "max": 300, "step": 10, "unit": "rpm", "default": 180 },
    { "key": "temp", "label": "温度", "min": 4, "max": 60, "step": 1, "unit": "℃", "default": 37 }
  ]
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` / `name` / `shortName` | string | 是 | 设备标识与展示名 |
| `visual` | string | 是 | 绘制器键 |
| `footprintMm` | object | 是 | 台面占位；用于比例与碰撞 |
| `heightMm` | number | 是 | 设备高度 |
| `slots` | array | 是 | 槽位；首版摇床 4 个，2×2 布置 |
| `slots[].accepts` | string[] | 是 | 接受的容器 `kind` |
| `params` | array | 是 | 参数定义；设备只有待机/运行，**无倒计时/自动完成**（D-09）。参数本身仅作面板设定值展示与记录，不驱动仿真时间 |

> 离心机首版只做到可放置、可加液、可启动/停止；参数含离心力 `rcf`，以及可选的展示用 `minutes`（沿用现网内容包，仅面板显示、可 `SET_PARAM` 记录，**不倒计时、不影响结果**，与 D-09「不计算仿真时间」一致）。孵化器不进首版，旧存档的「孵育」迁为等待说明（D-48）。

### 1.7 工具、耗材与取用点

```json
{
  "tools": [
    { "id": "pipette-p20", "name": "2–20 μL 移液枪", "kind": "pipette", "rangeUl": [2, 20], "requiresTipId": "tip-universal", "bodySingleUse": false },
    { "id": "pipette-p200", "name": "20–200 μL 移液枪", "kind": "pipette", "rangeUl": [20, 200], "requiresTipId": "tip-universal", "bodySingleUse": false },
    { "id": "pipette-p1000", "name": "100–1000 μL 移液枪", "kind": "pipette", "rangeUl": [100, 1000], "requiresTipId": "tip-universal", "bodySingleUse": false },
    { "id": "serological-pipette", "name": "一次性移液管", "kind": "serologicalPipette", "rangeUl": [100, 10000], "defaultUl": 1000, "bodySingleUse": true },
    { "id": "syringe", "name": "一次性注射器", "kind": "syringe", "rangeUl": [1000, 10000], "defaultUl": 1000, "bodySingleUse": true }
  ],
  "consumables": [
    { "id": "tip-universal", "name": "通用枪头", "kind": "pipetteTip", "singleUse": "tool" },
    { "id": "filter-025", "name": "针头式滤器", "kind": "filter", "singleUse": "tool" }
  ],
  "consumableBoxes": [
    { "id": "tip-box", "name": "枪头盒", "providesId": "tip-universal", "providesKind": "consumable", "visual": "tipbox" },
    { "id": "pipette-box", "name": "移液管盒", "providesId": "serological-pipette", "providesKind": "tool", "visual": "pipetteBox" },
    { "id": "filter-box", "name": "滤器盒", "providesId": "filter-025", "providesKind": "consumable", "visual": "filterBox" },
    { "id": "syringe-tray", "name": "注射器托盘", "providesId": "syringe", "providesKind": "tool", "visual": "syringeTray" }
  ]
}
```

- 取用点只出现在器材库，不占台面、不能装液体、不能被弃去（spec 6.1）。
- 点一次取一支全新的；耗材不计数（BR-14）。
- 移液枪本体可重复使用；枪头一次性，但可以反复吸取同一种溶液（D-73）。移液管整支一次性，也可以反复吸取同一种溶液；注射器整支一次性且用一次即弃。
- **v1.1**：`serologicalPipette` / `syringe` 的 `rangeUl` + `defaultUl` 用于浮动提示内**可调取液量**（US-62、D-81），不再「仅面板输入」。
- **v1.1 自定义耗材**写入 `biolab-library-v1.customConsumables`，结构与 `consumables[]` 条目同构（含 `id`/`name`/`kind`/`singleUse` 等），校验规则同 §1.8。
- **枪头只有一种通用规格**：不区分量程、不标大小，3 支移液枪共用 `tip-universal`；只有一个枪头盒，场景中只展示一种枪头外观（D-70）。
- 取用点从第 3 步起以模型固定在操作台底部：枪头盒、移液管盒、滤器盒和注射器托盘（D-74）；模型不占台面、不能装液体、不能被弃去。

### 1.8 内容包校验规则

启动时逐条校验，全部通过才进入实验台；失败进入只读错误页并列出「文件、条目 id、字段、原因」（BR-20）。

| 检查 | 失败处理 |
|---|---|
| `formatVersion` 受支持 | 错误页 |
| 所有数组存在且为数组 | 错误页 |
| 所有 `id` 在各自类型内唯一，且不与存档自定义试剂冲突 | 错误页或拒绝保存 |
| 容器 `capacityUl > 0`，`recommendedFillRatio` 合法 | 错误页 |
| `geometry.segments` ≥ 2，首点高度 0，高度严格递增，直径 > 0，末点等于瓶口高度 | 错误页 |
| 几何积分容量与 `capacityUl` 误差 < 1% | 错误页（提示运行校准任务） |
| `defaultSealId` 存在于 `seals` | 错误页 |
| `stock: true` 的容器有 `reagentId`，且试剂存在 | 错误页 |
| 设备槽位 id 唯一、矩形不重叠、`accepts` 非空 | 错误页 |
| 工具 `rangeUl` 合法，移液枪有 `requiresTipId` | 错误页 |
| `consumableBoxes.providesId` 存在 | 错误页 |
| 未知字段 | 忽略 |

### 1.9 内容包版本不一致

打开存档时比较 `archive.contentPack.id/version` 与当前内容包：

- 版本相同：正常加载。
- 版本不同但条目 id 都在：提示「内容包版本已变化」，正常加载，并把差异写进测试报告。
- 缺少存档引用的条目：缺失的实例显示「未知器材/未知试剂」，其余正常；相关步骤在回放时标为失效（spec 8.5）。

---

## 2. 存档（实验方案）

### 2.1 顶层结构

```json
{
  "formatVersion": 2,
  "appVersion": "1.0.0",
  "name": "摇瓶培养实验",
  "createdAt": "2026-11-26T10:00:00+08:00",
  "updatedAt": "2026-11-26T10:30:00+08:00",
  "contentPack": { "id": "default-bio-lab", "version": "1.0.0" },
  "ruleSetVersion": "2026.11.26.1",
  "config": { "constraintMode": "block", "overflowPolicy": "partial" },
  "customReagents": [],
  "actions": [],
  "captionOverrides": {},
  "cursor": 0
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `formatVersion` | number | 是 | 存档格式版本；旧版为 1，新版从 2 开始 |
| `appVersion` | string | 否 | 生成存档的应用版本，便于排查 |
| `name` | string | 是 | 方案名称；旧存档迁移时填「未命名实验」（D-57） |
| `createdAt` / `updatedAt` | string | 是 | ISO 8601 |
| `contentPack` | object | 是 | 引用的内容包 id 与版本 |
| `ruleSetVersion` | string | 是 | 规则集版本；没有规则时填 `"none"` |
| `config` | object | 是 | 操作约束强度与超容量策略；影响回放（BR-10） |
| `customReagents` | array | 是 | 自定义试剂模板，结构同内容包 1.2，`source` 为 `custom` |
| `actions` | array | 是 | 动作序列；**数组顺序就是步骤序号**，不存 `seq`（D-46） |
| `captionOverrides` | object | 是 | 动作 id → 字幕文字；没有或空字符串表示用默认字幕（US-45） |
| `cursor` | number | 否 | 当前回放位置；默认等于动作数 |

> 存档里不存 `invalid`。失效是重放时由前序步骤推导的（BR-15）；存了反而会过期。

### 2.2 动作类型与载荷

```json
{
  "id": "act-01",
  "type": "PLACE",
  "targetUid": "obj-01",
  "payload": { "itemId": "flask-250", "x": 120, "y": 80, "sealState": "open" },
  "note": "",
  "deleted": false,
  "matchedRuleIds": []
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | 是 | 动作标识；删除/恢复/字幕都按它引用 |
| `type` | enum | 是 | 见 2.3 |
| `targetUid` | string | 视类型 | 目标实例；`ADD_LIQUID` 排入弃去区时可省略 |
| `payload` | object | 是 | 扁平键值；见 2.3 |
| `note` | string | 否 | 备注 |
| `deleted` | boolean | 是 | 是否被删除；删除/恢复只改这个标记，不新增步骤 |
| `matchedRuleIds` | string[] | 是 | 命中的规则 id；**缓存**，重放时应重新计算，不能作为事实来源 |

### 2.3 动作清单

| `type` | `targetUid` | `payload` 必填 | 说明 |
|---|---|---|---|
| `PLACE` | 新实例 id | `itemId`, `x`, `y`, `sealState` | `sealState` 为 `open`/`closed`；`closed` 时带 `sealId` |
| `MOVE` | 被移动实例 | `x`, `y` | 一次拖动一条（BR-06） |
| `OPEN` | 容器 | `sealId`（可选，记录被揭开的封口） | 一次性封口在此作废 |
| `CLOSE` | 容器 | `sealId` | 沿用上次类型；默认 `screw-cap` |
| `LABEL` | 容器 | `text`；`color` 可选（`#RRGGBB`） | 贴标签或改标签；`text` 为空字符串表示清除标签（D-72） |
| `ADD_LIQUID` | 目标容器；排入弃去区时省略 | `sourceKind`, `volumeUl`, `toolId`, `freshTool`；`sourceUid` 与 `reagentId` 按来源填写；可选 `filterId`, `freshFilter`, `toWaste` | `sourceKind=stock` 时 `reagentId` 必填、`sourceUid` 可省略（省略表示虚拟库存，不要求台面有瓶）；`sourceKind=container` 时 `sourceUid` 必填。`toWaste: true` 表示排入弃去区。`toolId="legacy-panel"` 是第 2 步旧面板的兼容标识，不是内容包工具，不参与一次性状态（D-65） |
| `POUR` | 目标容器 | `sourceUid`, `volumeUl` | 弹框确认时提交的体积（5.4 流程 B，D-35 修订）；目标为摇瓶时写入 40% 硬上限钳制后的实际体积（BR-24、D-85） |
| `LOAD_DEVICE` | 设备 | `containerUid`, `slotId` | 装入槽位 |
| `UNLOAD_DEVICE` | 设备 | `containerUid`, `slotId` | 取出 |
| `SET_PARAM` | 设备 | `key`, `value` | 松手提交一条（BR-06） |
| `SET_DISPLAY_SCALE` | 容器/器材实例 | `scale` | 实例显示缩放（US-61、D-84）；**硬钳 0.4～2.5**（非法不写，越界钳制）；只影响绘制与命中，不改 `capacityUl`/`segments`/守恒；Inspector 滑条 UI 0.6～1.6 步进 0.05；槽内有效缩放 = 槽位 fit × scale |
| `START_DEVICE` | 设备 | 无 | 至少装入一个容器且参数有效 |
| `STOP_DEVICE` | 设备 | 无 | 运行中才能停止 |
| `WAIT_NOTE` | 无 | `durationSec`, `text` | 只是说明步骤，不计算实验时间（BR-16） |
| `DISCARD` | 被弃去实例 | 无 | 实例移除；设备里的容器按 BR-07 回到台面 |
| `OBSERVE` | 可选 | `text` | 记录观察 |
| `UNSUPPORTED` | 视迁移 | `originalType`, `originalPayload` | 旧存档迁移时无法转换的步骤；重放时标为失效 |

补充约定：

- `ADD_LIQUID.volumeUl` 必须 > 0；0 或负数直接拒绝。
- `sourceKind=stock` 时 `reagentId` 必须填；`sourceUid` 可省略，省略表示虚拟库存（第 2 步旧面板兼容路径，D-65）。`sourceKind=container` 时 `sourceUid` 必填，混合液由源容器的内容物按比例决定。
- `freshTool` 记录「本次吸液是否使用全新工具/枪头」；枪头、移液管复用同一种溶液时为 `false`（D-73）。一次性用品的全新/使用中由它推导（D-53）；同一种溶液的判断由工具会话完成，不写入存档。`toolId="legacy-panel"` 时忽略该字段，不产生一次性状态。
- `toolId` 对移液枪、移液管、注射器必填；面板路径也必须指定一支工具，不能凭空转移。唯一例外是第 2 步旧面板兼容路径的 `legacy-panel`。
- `filterId`/`freshFilter` 只在注射器过滤时出现。
- 动作数组的顺序就是步骤顺序；删除/恢复不改顺序，只改 `deleted`。
- 旧动作 `time` 字段不再使用；录制节奏由固定停留时间和动画时长决定（D-09、D-39）。

**第 2 步兼容动作（v1.6，临时）**

旧界面的「震荡 / 离心 / 孵育」按钮在第 2 步继续产生 v0.1 的旧类型动作，直到第 3 步换成 `LOAD_DEVICE` / `START_DEVICE` / `STOP_DEVICE`。这些动作只由第 2 步旧界面产生；第 3 步之后不再新增，但存档里出现时仍按 v0.1 语义重放（D-66）。

| `type` | `targetUid` | `payload` 必填 | 说明 |
|---|---|---|---|
| `SHAKE` | 设备 | `containerUid`, `dx`, `dy` | 一次点击一条记录；把容器 `hostId` 设为设备并移动位置 |
| `CENTRIFUGE` | 设备 | `containerUid`, `dx`, `dy` | 同上 |
| `INCUBATE` | 设备 | `containerUid`, `dx`, `dy` | 同上 |

规则引擎不把这三种兼容动作当作 6.6 的 7 种可触发操作。

### 2.4 自定义试剂与字幕

- `customReagents` 里的模板随方案导出/导入；`id` 不能与内置试剂冲突。
- `captionOverrides` 以动作 id 为键；删除某步后字幕仍保留，恢复该步时继续生效。
- 清空字幕（空字符串）表示回退到默认摘要（US-45）。

### 2.5 版本与迁移

`formatVersion` 从 2 开始；v0.1 的旧存档视为 1。迁移链逐级执行，每一步都是纯函数。

| 旧内容 | 新内容 |
|---|---|
| localStorage 键 `biolab-session-v1`，`{actions, cursor}` | 新键 `biolab-archive-v2`，包成 2.1 的结构 |
| 导出文件 `{version: 1, actions}` | 新导出 `{formatVersion: 2, ...}`，扩展名 `.lab.json`；旧 `.json` 仍可导入 |
| 动作 `time` | 丢弃（不计算实验时间） |
| 动作 `PLACE` / `MOVE` | 不变；`PLACE` 补 `sealState`（按 D-49） |
| 动作 `REMOVE` | `DISCARD` |
| 动作 `ADD`（来源是试剂定义） | `ADD_LIQUID`，`sourceKind: "stock"`、`toolId: "legacy-panel"`、`freshTool: false`；台面没有对应库存瓶时插入一条 `PLACE`（开口、确定性空位）补建，后续动作共享它（D-48、D-67） |
| 动作 `PARAM` | `SET_PARAM`；值保留 |
| 动作 `CAP` | 按迁移时的前序状态判断：原来开口 → `CLOSE`，原来已盖 → `OPEN`；封口类型默认 `screw-cap` |
| 动作 `SHAKE` / `CENTRIFUGE` | 生成 `LOAD_DEVICE`；在该容器最后一次此类动作处生成 `START_DEVICE`，并在该容器下一次被操作前补 `STOP_DEVICE`（D-48） |
| 动作 `INCUBATE` | `WAIT_NOTE`，文本「孵育」，时长沿用原值（首版没有培养箱） |
| 动作 `WAIT` | `WAIT_NOTE`，`durationSec = ms / 1000` |
| 动作 `OBSERVE` | 不变；旧 `note` 文本写入 `payload.text` |
| 体积 `ml` / `contents[].ml` | `volumeUl` / `contents[].volumeUl`，×1000 |
| `capped: boolean` | 封口状态；`true` 对应 `closed` + 默认封口 |
| `hostId` | 设备槽位；旧存档没有槽位信息，迁移时分配第一个空槽 |
| 无方案名 | `name: "未命名实验"` |
| 无时间戳 | 取迁移时刻 |
| 无内容包/规则版本 | `contentPack` 填当前默认包；`ruleSetVersion: "none"` |
| 无配置 | 用全局配置默认值 |
| 无法转换的步骤 | 生成 `UNSUPPORTED`，保留原始类型和载荷；重放时标为失效，不丢数据 |

> 旧存档迁移会把 `SHAKE` / `CENTRIFUGE` / `INCUBATE` 转成 `LOAD_DEVICE` / `START_DEVICE` / `STOP_DEVICE`；第 2 步旧界面新产生的同一批按钮操作则以兼容动作（2.3 的「第 2 步兼容动作」）保存，两者不冲突。第 3 步替换按钮时再迁移兼容动作。

迁移测试使用固定夹具：`tests/fixtures/archive-v1-*.json` 和 `tests/fixtures/localstorage-v1.json`。每个夹具都要有「迁移前后状态对比」的快照。

### 2.6 存储适配器

业务层只通过适配器存取，不直接调用浏览器接口（Q11、D-20）。

| 动作 | 输入 | 输出 | 说明 |
|---|---|---|---|
| `loadCurrent` | 无 | 存档或 null | 读取当前实验 |
| `saveCurrent` | 存档 | 无 | 每次提交后保存；失败时提示但不阻断操作 |
| `listPlans` | 无 | 方案摘要列表 | 名称、更新时间、步数 |
| `savePlan` | 存档 | 方案 id | 另存为 |
| `deletePlan` | 方案 id | 无 | 删除 |
| `exportPlan` | 存档 | 文本 | 生成 `.lab.json` |
| `importPlan` | 文本 | 存档 | 解析 + 迁移 + 校验 |

首版本地实现：

- 当前实验：`localStorage["biolab-archive-v2"]`
- 方案索引：`localStorage["biolab-plans-v2"]`
- 方案内容：`localStorage["biolab-plan-v2:<id>"]`
- **用户规则集（v1.1，D-77）**：`localStorage["biolab-rules-user-v1"]` — 与 §3.1 同构的整份规则集，外加本地 `ruleSetVersion`（如 `local-<n>`）
- **库本地覆盖（v1.1，D-78/D-79）**：`localStorage["biolab-library-v1"]` — `{ "deletedBuiltinIds": string[], "customConsumables": Consumable[], "customDevices"?: DeviceDef[] }`

> 后两键**不**随方案导出；清浏览器数据会丢失（重要规则用界面「导出规则」备份）。

未来接后端时新增一个适配器实现，业务层、界面、规则不改。

### 2.7 存档加载失败

| 情况 | 处理 |
|---|---|
| JSON 无法解析 / 结构不合法 | 降级为空实验台，提示「存档损坏」；不白屏 |
| `formatVersion` 高于当前支持 | 拒绝加载，提示「存档来自更高版本」；不尝试猜测 |
| 迁移某一步失败 | 该步变 `UNSUPPORTED` 并标失效；其余继续 |
| 内容包条目缺失 | 缺失实例显示「未知器材/试剂」；其余正常（BR-20） |
| **定义被本地删除（v1.1）** | 引用实例显示「未知器材/试剂」；可弃去；依赖操作阻止（BR-21） |
| 规则集版本不同 | 提示版本差异；规则按**当前生效源**（本地或文件）重新计算 |
| **本地规则键损坏（v1.1）** | 忽略本地键，回退 `rules.json` 并提示（BR-22） |

---

## 3. 规则文件

> **v1.1（D-77、BR-22）**：存在 `localStorage["biolab-rules-user-v1"]` 且可解析时，**本地整份覆盖**优先于本节描述的站点文件；本地结构与本节顶层相同，`ruleSetVersion` 保存时由界面递增（`local-<n>` 或时间戳）。恢复默认 = 删除该键。导出规则 = 下载与本节同构的 JSON。

> **v1.18（仅 UI，格式不变）**：规则编辑器显示试剂「名称（id）」、加入物二选一（`kind=reagent` 恰好只有这一种 / `kind=mixture` 至少含全部组分）、目标主条件「操作前已含」（`allOf`），以及 `anyOf`/`noneOf`/`everAdded` 高级折叠。**本节 JSON 字段、结构与匹配语义均不变**；编辑旧规则时原字段（含三个高级数组）无损保存。

### 3.1 顶层结构

```json
{
  "formatVersion": 1,
  "ruleSetVersion": "2026.11.26.1",
  "rules": []
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `formatVersion` | number | 是 | 规则格式版本，首版 1 |
| `ruleSetVersion` | string | 是 | 整个规则集一个版本号；写入存档（D-26）；缺失时按 `"unversioned"` 加载并提示；**界面保存时递增本地版本** |
| `rules` | array | 是 | 规则列表；顺序就是执行顺序 |

### 3.2 单条规则

```json
{
  "id": "demo-a-into-b",
  "name": "示例：甲加入含乙的液体",
  "enabled": true,
  "trigger": {
    "operation": "addLiquid",
    "added": { "kind": "reagent", "reagentId": "reagent-a" },
    "target": {
      "allOf": ["reagent-b"],
      "anyOf": [],
      "noneOf": [],
      "everAdded": []
    }
  },
  "effects": [
    { "type": "colorChange", "color": "#d64545", "durationSec": 2 },
    { "type": "bubbles", "intensity": "medium", "durationSec": 5 },
    { "type": "text", "text": "甲与乙接触，产生气体", "durationSec": 4 }
  ]
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | 是 | 规则标识，文件内唯一 |
| `name` | string | 是 | 展示名；时间线标注用 |
| `enabled` | boolean | 否 | 默认 `true`；`false` 时跳过 |
| `trigger` | object | 是 | 见 3.3 |
| `effects` | array | 是 | 至少一项；见 3.4 |

### 3.3 触发条件

**可触发的操作**（首版只有 7 种，spec 6.6）：

| `operation` | 对应动作 | 是否支持 `added` |
|---|---|---|
| `addLiquid` | `ADD_LIQUID` | 是 |
| `pour` | `POUR` | 是 |
| `open` | `OPEN` | 否 |
| `close` | `CLOSE` | 否 |
| `loadDevice` | `LOAD_DEVICE` | 否 |
| `startDevice` | `START_DEVICE` | 否 |
| `discard` | `DISCARD` | 否 |

**加入物条件**：

```json
{ "kind": "reagent", "reagentId": "reagent-a" }
```

```json
{ "kind": "mixture", "allOf": ["plasmid", "buffer"] }
```

- `reagent`：加入物必须是这一种试剂。
- `mixture`：加入物必须**同时含有**列出的全部成分；用于「质粒-buffer 复合物」。
- 目前不支持「任一」「不含」的加入物条件；需要时扩充规则引擎（X7）。

**目标容器条件**（四个数组都填试剂 id，空数组表示不限制）：

| 字段 | 含义 | 典型用法 |
|---|---|---|
| `allOf` | 目标**现在**必须全部含有 | 「细胞里已有质粒」 |
| `anyOf` | 目标**现在**至少含有其中一种 | 「含细胞或组织」 |
| `noneOf` | 目标**现在**不含其中任何一种 | 「不含抗生素」 |
| `everAdded` | 目标**曾经**加入过（只增不减的记录） | 成分可能已被前一条规则消耗掉 |

> `allOf` 看现在，`everAdded` 看历史。转染的例子用 `allOf` 就够；如果前一条规则消耗了质粒，第二条规则要判断「曾加入过质粒」，就用 `everAdded`。

### 3.4 表现库

| `type` | 参数 | 效果 |
|---|---|---|
| `noChange` | 无 | 画面与内容物都不变；通常和 `text` 搭配 |
| `colorChange` | `color`（#RRGGBB）、`durationSec` | 液体颜色改变；0 表示立即 |
| `turbidity` | `level`：`clear`/`slight`/`moderate`/`heavy`、`durationSec` | 浑浊/澄清 |
| `precipitate` | `color`、`amount`：`low`/`medium`/`high`、`durationSec` | 瓶底出现固体 |
| `bubbles` | `intensity`：`low`/`medium`/`high`、`durationSec` | 冒泡 |
| `mist` | `color`、`intensity`、`durationSec` | 瓶口冒雾/烟 |
| `temperatureHint` | `mode`：`hot`/`cold`、`durationSec` | 温度提示、水汽或结霜 |
| `volumeChange` | `deltaUl`（正负均可）、`durationSec` | 液面升降；受容量约束，停在满 |
| `addComponent` | `reagentId` 或 `name`+`color`；`volumeUl` | 内容物新增一项 |
| `consumeComponent` | `reagentId` 或 `componentId` | 内容物移除一项 |
| `text` | `text`、`durationSec` | 场景文字提示 |

约定：

- `durationSec = 0` 表示**持续**，直到被后续表现覆盖；`> 0` 表示播放这么多秒后回到原状。播放时间不是实验时间（BR-16）。
- 同一规则内按数组顺序执行；同一步匹配多条规则时按规则顺序执行，后一条的同类表现覆盖前一条（spec 6.6）。
- 规则表现可以突破体积守恒（液面升降、生成/消耗成分），但仍受容器容量约束（spec 6.6）。
- `addComponent` 用 `name`+`color` 时，生成一个规则专属成分；它的稳定标识由「规则 id + 表现序号」派生，保证重放一致。用 `reagentId` 时必须在「内容包 + 当前存档自定义试剂」里存在。
- 规则不能直接改写整个状态，只能通过表现库。

### 3.5 示例二：转染

```json
{
  "formatVersion": 1,
  "ruleSetVersion": "2026.11.26.1",
  "rules": [
    {
      "id": "transfection-1",
      "name": "质粒复合物加入细胞",
      "enabled": true,
      "trigger": {
        "operation": "addLiquid",
        "added": { "kind": "mixture", "allOf": ["plasmid", "buffer"] },
        "target": { "allOf": ["cell"] }
      },
      "effects": [
        { "type": "noChange" },
        { "type": "text", "text": "质粒复合物已加入细胞", "durationSec": 4 }
      ]
    },
    {
      "id": "transfection-2",
      "name": "加入转染试剂",
      "enabled": true,
      "trigger": {
        "operation": "addLiquid",
        "added": { "kind": "reagent", "reagentId": "transfection-reagent" },
        "target": { "allOf": ["cell", "plasmid"] }
      },
      "effects": [
        { "type": "noChange" },
        { "type": "text", "text": "加入转染试剂，转染完成", "durationSec": 4 }
      ]
    }
  ]
}
```

### 3.6 校验、错误码与加载失败

**校验用的试剂表 = 内容包 + 当前存档的自定义试剂**。打开不同存档后重新校验；两边都不存在的试剂才视为错误（D-63）。

| 错误码 | 含义 | 处理 |
|---|---|---|
| E-001 | JSON 无法解析 | 整个文件失败 → 空规则集 + 提示 |
| E-002 | 缺少 `formatVersion` 或不受支持 | 整个文件失败 → 空规则集 + 提示 |
| E-003 | `rules` 不是数组 | 整个文件失败 → 空规则集 + 提示 |
| E-004 | 规则 `id` 重复 | 跳过后出现的重复项，保留第一条 |
| E-005 | 缺少 `id`/`name`/`trigger`/`effects` | 跳过该条 |
| E-006 | `operation` 不在 7 种内 | 跳过该条 |
| E-007 | `added` 结构不合法，或 `addLiquid`/`pour` 缺少 `added` | 跳过该条 |
| E-008 | `target` 字段不是字符串数组 | 跳过该条 |
| E-009 | 引用了不存在的试剂（内容包和当前存档都没有） | 跳过该条 |
| E-010 | `effects` 为空，或表现 `type` 未知 | 跳过该条 |
| E-011 | 表现参数不合法（颜色、强度、秒数、体积） | 跳过该条 |
| E-012 | `ruleSetVersion` 缺失 | 按 `"unversioned"` 加载并提示，不跳过 |

单条规则出错只跳过自身，其他规则、界面和历史不受影响（BR-12）。整个文件缺失或无法解析时，以空规则集运行并提示（BR-20）。

**v1.1 补充**：本地键损坏时**回退站点文件**并提示（不要直接空规则集，除非文件也失败）；界面「校验」复用上表错误码；保存失败（E-001～E-011 级）**不写盘**。

---

## 4. 全局配置

```json
{
  "formatVersion": 1,
  "constraintMode": "block",
  "overflowPolicy": "partial",
  "recording": { "speed": 1, "holdSec": 2, "captions": true }
}
```

| 字段 | 类型 | 必填 | 取值 | 默认 |
|---|---|---|---|---|
| `formatVersion` | number | 是 | 1 | 1 |
| `constraintMode` | enum | 是 | `block`（阻止并说明）/ `warn`（警告但允许）/ `off`（不校验） | `block` |
| `overflowPolicy` | enum | 是 | `partial`（只转可容纳部分）/ `block`（阻止）/ `overflow`（允许溢出） | `partial` |
| `recording.speed` | number | 否 | 0.5–4 | 1 |
| `recording.holdSec` | number | 否 | ≥0 | 2 |
| `recording.captions` | boolean | 否 | 默认是否烧录字幕 | true |

- 前两项（约束/超容量）会写进存档，影响回放结果（BR-10、D-51、D-61）。
- 首版不做设置界面；改文件后刷新页面生效。
- **v1.1（US-64）**：`recording.holdSec` 读入录制弹窗作为**每步停留默认值**，弹窗可改本次值（不回写文件，除非以后做设置界面）。
- 缺失或非法时用默认值并提示，不阻断实验。

---

## 5. 测试夹具建议

| 夹具 | 用途 | 关键点 |
|---|---|---|
| `content-pack-min.json` | 最小内容包 | 1 种试剂、1 个容器、1 台设备、1 个工具 |
| `content-pack-full.json` | 首版完整内容包 | 6 种摇瓶、7 种试剂、摇床、3 支移液枪、7 类一次性用品 |
| `content-pack-invalid-*.json` | 校验失败 | 几何不单调、容量不匹配、引用缺失、槽位重叠 |
| `rules-empty.json` | 空规则集 | 行为与无规则一致 |
| `rules-demo.json` | 变色 + 无变化 | 规则接口测试 |
| `rules-invalid-*.json` | 单条规则错误 | E-004～E-011，其他规则仍生效 |
| `rules-user-local.json`（v1.1） | 本地规则键夹具 | 与文件同构；测优先级/恢复默认 |
| `library-overlay.json`（v1.1） | 库覆盖夹具 | `deletedBuiltinIds` + `customConsumables` |
| `archive-v1-basic.json` | 旧存档迁移 | 放置、加液、盖盖、等待、观察 |
| `archive-v1-devices.json` | 旧设备动作迁移 | 震荡、离心、孵育 |
| `archive-v1-corrupt.json` | 损坏存档 | 降级空实验台 |
| `archive-v2-full.json` | 新存档完整示例 | 自定义试剂、字幕覆盖、删除标记 |

夹具放在 `tests/fixtures/`；不要放进 `public/`，避免被打包到产物。

---

## 6. 变更流程

1. 字段、枚举、路径、版本号任何一项变化，先改 spec 并升版。
2. 再改本文，提升对应的 `formatVersion`。
3. 再改实现与测试；迁移器必须能处理上一版。
4. 在 `docs/README.md` 更新受影响文档的状态。
5. 不允许「代码先改、文档后补」；存档格式尤其不能。
