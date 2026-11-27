import type { ActionType, ItemDef } from '../types'

export const CATEGORY_LABELS: Record<string, string> = {
  consumable: '耗材',
  equipment: '设备',
  reagent: '试剂',
}

export const ACTION_LABELS: Record<ActionType, string> = {
  PLACE: '放置',
  MOVE: '移动',
  REMOVE: '丢弃',
  ADD: '加液',
  PARAM: '设置参数',
  CAP: '盖盖',
  SHAKE: '震荡',
  CENTRIFUGE: '离心',
  INCUBATE: '孵育',
  WAIT: '等待',
  OBSERVE: '观察',
}

export const ITEMS: ItemDef[] = [
  {
    id: 'flask-125', name: '125 mL 三角摇瓶', shortName: '小摇瓶', category: 'consumable',
    visual: 'flask', color: '#b9d9e8', capacity: 125, capacityUl: 125000, unit: 'mL', defaultVolume: 0,
    actions: ['ADD', 'CAP', 'SHAKE', 'INCUBATE', 'MOVE', 'REMOVE', 'OBSERVE'],
    desc: '多宁一次性 PETG 摇瓶，适合小体积培养',
  },
  {
    id: 'flask-250', name: '250 mL 三角摇瓶', shortName: '摇瓶', category: 'consumable',
    visual: 'flask', color: '#b9d9e8', capacity: 250, capacityUl: 250000, unit: 'mL', defaultVolume: 0,
    actions: ['ADD', 'CAP', 'SHAKE', 'INCUBATE', 'MOVE', 'REMOVE', 'OBSERVE'],
    desc: '带刻度三角培养瓶，适合悬浮培养与震荡培养',
  },
  {
    id: 'flask-500', name: '500 mL 三角摇瓶', shortName: '大摇瓶', category: 'consumable',
    visual: 'flask', color: '#b9d9e8', capacity: 500, capacityUl: 500000, unit: 'mL', defaultVolume: 0,
    actions: ['ADD', 'CAP', 'SHAKE', 'INCUBATE', 'MOVE', 'REMOVE', 'OBSERVE'],
    desc: '大容量三角培养瓶',
  },
  {
    id: 'flask-1000', name: '1000 mL 三角摇瓶', shortName: '1L摇瓶', category: 'consumable',
    visual: 'flask', color: '#b9d9e8', capacity: 1000, capacityUl: 1_000_000, unit: 'mL', defaultVolume: 0,
    actions: ['ADD', 'CAP', 'SHAKE', 'INCUBATE', 'MOVE', 'REMOVE', 'OBSERVE'],
    desc: '多宁一次性 PETG 摇瓶，中等体积培养',
  },
  {
    id: 'flask-3000', name: '3000 mL 摇瓶', shortName: '3L摇瓶', category: 'consumable',
    visual: 'flask', color: '#b9d9e8', capacity: 3000, capacityUl: 3_000_000, unit: 'mL', defaultVolume: 0,
    actions: ['ADD', 'CAP', 'SHAKE', 'INCUBATE', 'MOVE', 'REMOVE', 'OBSERVE'],
    desc: 'Corning 3L Fernbach 摇瓶（瓶身尺寸为近似值）',
  },
  {
    id: 'flask-5000', name: '5000 mL 三角摇瓶', shortName: '5L摇瓶', category: 'consumable',
    visual: 'flask', color: '#b9d9e8', capacity: 5000, capacityUl: 5_000_000, unit: 'mL', defaultVolume: 0,
    actions: ['ADD', 'CAP', 'SHAKE', 'INCUBATE', 'MOVE', 'REMOVE', 'OBSERVE'],
    desc: '多宁 5L 一次性 PETG 摇瓶，带提手',
  },
  {
    id: 'tube-15', name: '15 mL 离心管', shortName: '离心管', category: 'consumable',
    visual: 'tube', color: '#d6e6f0', capacity: 15, capacityUl: 15000, unit: 'mL', defaultVolume: 0,
    actions: ['ADD', 'CAP', 'CENTRIFUGE', 'MOVE', 'REMOVE', 'OBSERVE'],
    desc: '带螺旋盖锥形离心管',
  },
  {
    id: 'dish-90', name: '90 mm 培养皿', shortName: '培养皿', category: 'consumable',
    visual: 'dish', color: '#cfe3ee', capacity: 25, capacityUl: 25000, unit: 'mL', defaultVolume: 0,
    actions: ['ADD', 'INCUBATE', 'MOVE', 'REMOVE', 'OBSERVE'],
    desc: '无菌平皿，用于涂板与菌落培养',
  },
  {
    id: 'beaker-250', name: '250 mL 烧杯', shortName: '烧杯', category: 'consumable',
    visual: 'beaker', color: '#c3d9e6', capacity: 250, capacityUl: 250000, unit: 'mL', defaultVolume: 0,
    actions: ['ADD', 'MOVE', 'REMOVE', 'OBSERVE'],
    desc: '玻璃烧杯，带刻度',
  },
  {
    id: 'wellplate-96', name: '96 孔板', shortName: '96孔板', category: 'consumable',
    visual: 'wellplate', color: '#dbe6f0', capacity: 200, capacityUl: 200, unit: 'μL', defaultVolume: 0,
    actions: ['ADD', 'INCUBATE', 'MOVE', 'REMOVE', 'OBSERVE'],
    desc: '标准 96 孔培养板',
  },
  {
    id: 'pipette-1000', name: '1000 μL 移液枪', shortName: '移液枪', category: 'consumable',
    visual: 'pipette', color: '#8fa6b8',
    actions: ['MOVE', 'REMOVE', 'OBSERVE'],
    desc: '可调式单道移液器，量程 100–1000 μL',
  },
  {
    id: 'tipbox', name: '枪头盒', shortName: '枪头盒', category: 'consumable',
    visual: 'tipbox', color: '#a9c0d0',
    actions: ['MOVE', 'REMOVE', 'OBSERVE'],
    desc: '96 支装无菌吸头盒',
  },
  {
    id: 'shaker', name: '恒温摇床', shortName: '摇床', category: 'equipment',
    visual: 'shaker', color: '#7d8f9e',
    params: [
      { key: 'rpm', label: '转速', min: 0, max: 300, step: 10, unit: 'rpm', default: 180 },
      { key: 'temp', label: '温度', min: 4, max: 60, step: 1, unit: '℃', default: 37 },
    ],
    actions: ['SHAKE', 'WAIT', 'MOVE', 'OBSERVE'],
    desc: '恒温震荡培养摇床，可放置摇瓶',
  },
  {
    id: 'centrifuge', name: '台式离心机', shortName: '离心机', category: 'equipment',
    visual: 'centrifuge', color: '#8797a6',
    params: [
      { key: 'rcf', label: '离心力', min: 100, max: 15000, step: 100, unit: '×g', default: 3000 },
      { key: 'minutes', label: '时间', min: 1, max: 60, step: 1, unit: 'min', default: 5 },
    ],
    actions: ['CENTRIFUGE', 'WAIT', 'MOVE', 'OBSERVE'],
    desc: '台式高速离心机，可放置离心管',
  },
  {
    id: 'incubator', name: 'CO₂ 培养箱', shortName: '培养箱', category: 'equipment',
    visual: 'incubator', color: '#93a3b1',
    params: [
      { key: 'temp', label: '温度', min: 20, max: 60, step: 1, unit: '℃', default: 37 },
      { key: 'co2', label: 'CO₂', min: 0, max: 10, step: 0.5, unit: '%', default: 5 },
    ],
    actions: ['INCUBATE', 'WAIT', 'MOVE', 'OBSERVE'],
    desc: '细胞培养箱，控温控 CO₂',
  },
  {
    id: 'hood', name: '超净工作台', shortName: '超净台', category: 'equipment',
    visual: 'hood', color: '#9fb0bd',
    actions: ['WAIT', 'MOVE', 'OBSERVE'],
    desc: '无菌操作台，进行无菌操作',
  },
  {
    id: 'microscope', name: '倒置显微镜', shortName: '显微镜', category: 'equipment',
    visual: 'microscope', color: '#8595a4',
    actions: ['OBSERVE', 'MOVE'],
    desc: '用于观察细胞形态',
  },
  {
    id: 'lb-broth', name: 'LB 液体培养基', shortName: 'LB培养基', category: 'reagent',
    visual: 'bottle', color: '#d9c98a', defaultVolume: 500, unit: 'mL',
    actions: ['ADD', 'MOVE', 'OBSERVE'],
    desc: '细菌液体培养基，淡黄色澄清',
  },
  {
    id: 'pbs', name: 'PBS 缓冲液', shortName: 'PBS', category: 'reagent',
    visual: 'bottle', color: '#cfe6f5', defaultVolume: 500, unit: 'mL',
    actions: ['ADD', 'MOVE', 'OBSERVE'],
    desc: '磷酸盐缓冲液，无色透明',
  },
  {
    id: 'ampicillin', name: '氨苄青霉素', shortName: '氨苄', category: 'reagent',
    visual: 'bottle', color: '#e6cf9f', defaultVolume: 100, unit: 'mL',
    actions: ['ADD', 'MOVE', 'OBSERVE'],
    desc: '抗生素母液，常用于抗性筛选',
  },
  {
    id: 'water', name: '无菌蒸馏水', shortName: '蒸馏水', category: 'reagent',
    visual: 'bottle', color: '#d8ecf7', defaultVolume: 500, unit: 'mL',
    actions: ['ADD', 'MOVE', 'OBSERVE'],
    desc: '无菌去离子水',
  },
  {
    id: 'phenol-red', name: '酚红指示剂', shortName: '酚红', category: 'reagent',
    visual: 'bottle', color: '#e5a0a8', defaultVolume: 100, unit: 'mL',
    actions: ['ADD', 'MOVE', 'OBSERVE'],
    desc: 'pH 指示剂，酸性偏黄碱性偏红',
  },
  {
    id: 'trypsin', name: '胰蛋白酶', shortName: '胰酶', category: 'reagent',
    visual: 'bottle', color: '#d7e3b8', defaultVolume: 100, unit: 'mL',
    actions: ['ADD', 'MOVE', 'OBSERVE'],
    desc: '消化酶，用于细胞传代',
  },
  {
    id: 'dmem', name: 'DMEM 完全培养基', shortName: 'DMEM', category: 'reagent',
    visual: 'bottle', color: '#e0b98f', defaultVolume: 500, unit: 'mL',
    actions: ['ADD', 'MOVE', 'OBSERVE'],
    desc: '动物细胞培养基，含血清呈淡红色',
  },
]

export const ITEM_MAP: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]))
