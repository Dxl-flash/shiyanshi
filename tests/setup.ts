import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { DEFAULT_PACK } from '../src/data/defaultPack'
import { applyCatalog } from '../src/data/catalog'

// 测试环境与浏览器启动一致：界面目录由正式内容包派生。
applyCatalog(DEFAULT_PACK)

afterEach(() => {
  cleanup()
})
