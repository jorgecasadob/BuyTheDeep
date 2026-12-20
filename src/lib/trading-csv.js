// Export only journal fields. Keep account identifiers and analytics preferences private.
export function tradingCsv(rows, language) {
  const es = language === 'es'
  const separator = es ? ';' : ','
  const heading = es
    ? [
        'Símbolo',
        'Tipo',
        'Estado',
        'Apertura',
        'Cierre',
        'Objetivo (%)',
        'Rentabilidad (%)',
        'Origen',
      ]
    : ['Ticker', 'Type', 'Status', 'Opened', 'Closed', 'Target (%)', 'Return (%)', 'Source']
  const sources = es
    ? { manual: 'Manual', research: 'Investigación', scanner: 'Escáner' }
    : { manual: 'Manual', research: 'Research', scanner: 'Scanner' }

  // Preserve numeric losses and zero returns. Blank cells mean no value was recorded.
  function percent(value) {
    if (value == null || !/^-?\d+(\.\d+)?$/.test(String(value))) return ''
    return es ? String(value).replace('.', ',') : String(value)
  }
  function text(value) {
    const raw = String(value ?? '')
    const safe = /^[\s\uFEFF]*[=+@-]/.test(raw) ? "'" + raw : raw
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  const lines = rows.map((row) =>
    [
      text(row.symbol),
      row.practice ? (es ? 'Práctica' : 'Practice') : es ? 'Real' : 'Actual',
      row.closed_on ? (es ? 'Cerrada' : 'Closed') : es ? 'Abierta' : 'Open',
      text(row.opened_on),
      text(row.closed_on),
      percent(row.target_pct),
      row.closed_on ? percent(row.return_pct) : '',
      Object.hasOwn(sources, row.origin) ? sources[row.origin] : '',
    ].join(separator),
  )
  // Excel detects UTF-8 accents from the byte-order mark.
  return '\uFEFF' + [heading.join(separator), ...lines].join('\r\n') + '\r\n'
}

export function downloadTradingCsv(rows, language, mode, status) {
  const blob = new Blob([tradingCsv(rows, language)], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `BuyTheDeep-${mode}-${status}.csv`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
