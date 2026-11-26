import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { labStore } from './engine/store'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// 规则文件固定从站点 rules/rules.json 读取；第 2 步文件为空规则集。
void labStore.loadRulesFromUrl()
