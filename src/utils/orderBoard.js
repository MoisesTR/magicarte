const activeColumns = [
  { key: 'pending', label: 'Pendiente', dot: 'bg-yellow-400', headerBg: 'bg-yellow-50', textColor: 'text-yellow-800', border: 'border-yellow-100', badgeBg: 'bg-yellow-100' },
  { key: 'confirmed', label: 'Confirmado', dot: 'bg-blue-400', headerBg: 'bg-blue-50', textColor: 'text-blue-800', border: 'border-blue-100', badgeBg: 'bg-blue-100' },
  { key: 'in_progress', label: 'En Proceso', dot: 'bg-purple-400', headerBg: 'bg-purple-50', textColor: 'text-purple-800', border: 'border-purple-100', badgeBg: 'bg-purple-100' },
  { key: 'ready', label: 'Listo para Entregar', dot: 'bg-teal-400', headerBg: 'bg-teal-50', textColor: 'text-teal-800', border: 'border-teal-100', badgeBg: 'bg-teal-100' },
]

const completedColumn = { key: 'completed', label: 'Entregado', dot: 'bg-green-400', headerBg: 'bg-green-50', textColor: 'text-green-800', border: 'border-green-100', badgeBg: 'bg-green-100' }

export const ACTIVE_BOARD_STATUSES = activeColumns.map(column => column.key)

/** Board columns; delivered orders show for a past month, or while searching across every month. */
export function boardColumnsFor(month, currentMonth, searching = false) {
  return searching || (month !== 'all' && month !== currentMonth) ? [...activeColumns, completedColumn] : activeColumns
}
