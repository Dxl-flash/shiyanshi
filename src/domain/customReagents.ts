import { bottleDefForReagent, buildIndexWithLegacy } from './contentPack'
import type { ContentPackIndex, ReagentDef } from './types'

/**
 * 自定义试剂（spec US-03～05、data-formats 2.4 customReagents）。
 *
 * 自定义试剂随实验方案保存；保存时为其派生一只库存瓶容器定义并入索引，
 * 使「器材库出现该试剂且可放置吸液」只依赖配置数据。
 * 库存瓶派生规则见 contentPack.bottleDefForReagent（与内置缺瓶补齐同源）。
 */

/**
 * 在基础索引上叠加自定义试剂（重建试剂列表、库存瓶与旧 id 映射）。
 * 无自定义试剂时返回原索引引用，调用方可短路。
 */
export function withCustomReagents(base: ContentPackIndex, customs: ReagentDef[]): ContentPackIndex {
  if (customs.length === 0) return base
  const pack = base.pack
  const reagentIds = new Set(pack.reagents.map((item) => item.id))
  const valid = customs.filter((item) => !reagentIds.has(item.id))
  if (valid.length === 0) return base
  const derived = {
    ...pack,
    reagents: [...pack.reagents, ...valid],
    containers: [...pack.containers, ...valid.map(bottleDefForReagent)],
  }
  return buildIndexWithLegacy(derived)
}
