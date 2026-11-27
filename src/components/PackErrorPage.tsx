interface Props {
  file: string
  errors: string[]
}

/**
 * 内容包只读错误页（BR-20、data-formats 1.8）：
 * 启动加载失败时列出「文件、条目、字段、原因」，不进入实验台。
 */
export function PackErrorPage({ file, errors }: Props) {
  return (
    <main className="pack-error" style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: '#F4F6F9', padding: 24, fontFamily: 'system-ui, sans-serif',
    }}>
      <section style={{
        maxWidth: 720, width: '100%', background: '#fff', borderRadius: 12,
        border: '1px solid #E2E8F0', padding: '28px 32px',
        boxShadow: '0 8px 24px rgba(16,24,40,0.08)',
      }}>
        <h1 style={{ fontSize: 20, margin: '0 0 6px', color: '#B42318' }}>内容包加载失败</h1>
        <p style={{ fontSize: 13, color: '#667085', margin: '0 0 16px' }}>
          文件 <code style={{ background: '#F2F4F7', padding: '1px 6px', borderRadius: 4 }}>{file}</code> 未通过校验，
          实验台为只读禁用状态。修正后刷新页面重试。
        </p>
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
          {errors.map((error) => (
            <li key={error} style={{
              fontSize: 13, color: '#344054', background: '#FFFAEB',
              border: '1px solid #FEDF89', borderRadius: 6, padding: '8px 12px',
              fontFamily: 'ui-monospace, monospace',
            }}>
              <span style={{ color: '#B54708', marginRight: 8 }}>×</span>
              {error}
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
