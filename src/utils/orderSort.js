const priorityOrder = { urgent: 0, normal: 1, low: 2 }

export function orderComparator(sortBy = 'created_at') {
  return (a, b) => {
    switch (sortBy) {
      case 'priority':
        return (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1)
      case 'delivery_date':
        if (!a.estimated_delivery_date) return b.estimated_delivery_date ? 1 : 0
        if (!b.estimated_delivery_date) return -1
        return new Date(a.estimated_delivery_date) - new Date(b.estimated_delivery_date)
      case 'order_date':
        return new Date(b.order_date) - new Date(a.order_date)
      case 'created_at':
        return new Date(b.created_at) - new Date(a.created_at)
      default:
        return 0
    }
  }
}
