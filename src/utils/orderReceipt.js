// Customer-facing order receipt: one image that reads as a pending order before
// the deposit and as a payment receipt afterwards, ready to send by WhatsApp.
import { getOrderChargeTotal, getPaymentSummary } from './orderPayments.js'

const PAYMENT_METHODS = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta' }
// Pickup point named on the order (written in its address field), if any.
const PICKUP_POINTS = [
  { pattern: /puente\s+(el\s+)?ed[eé]n|\bed[eé]n\b/i, name: 'Puente El Edén' },
  { pattern: /campo\s+bruce/i, name: 'Campo Bruce' },
]
const STAGES = {
  pending: { title: 'Pedido', label: 'Pendiente de anticipo' },
  deposit: { title: 'Comprobante', label: 'Anticipo recibido' },
  paid: { title: 'Comprobante', label: 'Pagado' },
}

const toNumber = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0)
const half = (value) => Math.round(toNumber(value) * 50) / 100

/** Readable date such as "4 dic 2026" for a stored 'YYYY-MM-DD'. */
export function receiptDate(value) {
  if (!value) return ''
  return new Date(`${String(value).slice(0, 10)}T12:00:00Z`)
    .toLocaleDateString('es-NI', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .replace('.', '')
}

function deliveryOf(order) {
  const address = String(order.delivery_address || '').trim()
  if (order.delivery_method !== 'delivery') {
    // "pickup" is the order form's default, so without a named point nothing was agreed yet.
    const point = PICKUP_POINTS.find(({ pattern }) => pattern.test(address))
    return { label: point ? `Retiro en ${point.name}` : 'Entrega por confirmar', detail: null, date: order.estimated_delivery_date || null }
  }
  if (/cargo\s*trans/i.test(address)) {
    return { label: 'Envío por CargoTrans', detail: address, date: order.estimated_delivery_date || null }
  }
  const recipient = String(order.recipient_name || '').trim()
  const detail = [address, recipient && `Recibe: ${recipient}`].filter(Boolean).join(' · ') || null
  return { label: 'Delivery en Managua', detail, date: order.estimated_delivery_date || null }
}

function itemOf(item) {
  const units = toNumber(item.units_per_presentation)
  const quantity = toNumber(item.quantity) || 1
  const detail = item.presentation_label
    ? units > 1 ? `${item.presentation_label} (${quantity * units} piezas)` : item.presentation_label
    : null
  const unitPrice = toNumber(item.unit_price)
  return { name: item.product_name, detail, quantity, unitPrice, subtotal: toNumber(item.subtotal) || unitPrice * quantity, perSet: Boolean(item.presentation_label) && units > 1 }
}

/** Everything the receipt shows, derived from a stored order with its items and payments. */
export function orderReceipt(order) {
  const total = getOrderChargeTotal(order)
  const delivery = deliveryOf(order)
  const fee = toNumber(order.delivery_fee)
  // The shipping cost is unknown while the delivery is undecided, or for a Managua delivery not yet priced.
  const deliveryPending = delivery.label === 'Entrega por confirmar' || (delivery.label === 'Delivery en Managua' && fee <= 0)
  const summary = getPaymentSummary(order.order_payments, total)
  const stage = summary.status === 'unpaid' ? 'pending' : summary.status === 'paid' ? 'paid' : 'deposit'
  return {
    number: `#${order.order_number}`,
    date: order.order_date,
    customer: order.customer_name || '',
    phone: order.customer_phone || '',
    stage,
    title: STAGES[stage].title,
    stageLabel: STAGES[stage].label,
    items: (order.order_items || []).map(itemOf),
    productTotal: toNumber(order.total_amount),
    deliveryFee: fee,
    delivery,
    deliveryPending,
    total,
    payments: (order.order_payments || []).map(payment => ({
      date: payment.paid_at,
      method: PAYMENT_METHODS[payment.method] || payment.method || 'Pago',
      amount: toNumber(payment.amount),
    })),
    paid: summary.paid,
    balance: summary.balance,
    depositDue: stage === 'pending' ? half(total) : 0,
  }
}

/** Body rows in drawing order; `right` holds an amount aligned to the right edge. */
export function receiptRows(receipt, money) {
  const rows = [{ text: 'Cliente', style: 'section' }, { text: receipt.customer, style: 'strong' }]
  if (receipt.phone) rows.push({ text: receipt.phone, style: 'muted' })

  rows.push({ text: 'Productos', style: 'section' })
  for (const item of receipt.items) {
    rows.push({ text: `${item.quantity} × ${item.name}`, right: money(item.subtotal) })
    // A unit price only helps with several pieces; a set's price is per set, not per piece.
    const price = item.quantity > 1 ? `${money(item.unitPrice)} ${item.perSet ? 'por set' : 'c/u'}` : null
    const note = [item.detail, price].filter(Boolean).join(' · ')
    if (note) rows.push({ text: note, style: 'muted' })
  }
  if (receipt.deliveryFee > 0) rows.push({ text: 'Envío', right: money(receipt.deliveryFee) })
  else if (receipt.deliveryPending) rows.push({ text: 'Envío', right: 'Por confirmar' })
  rows.push({ text: receipt.deliveryPending ? 'Total (sin envío)' : 'Total', right: money(receipt.total), style: 'total' })

  rows.push({ text: 'Entrega', style: 'section' }, { text: receipt.delivery.label })
  if (receipt.delivery.detail) rows.push({ text: receipt.delivery.detail, style: 'muted' })
  if (receipt.delivery.date) rows.push({ text: `Fecha estimada: ${receiptDate(receipt.delivery.date)}`, style: 'muted' })

  rows.push({ text: 'Pagos', style: 'section' })
  if (!receipt.payments.length) rows.push({ text: 'Aún no hay pagos', style: 'muted' })
  for (const payment of receipt.payments) {
    rows.push({ text: `${payment.method} · ${receiptDate(payment.date)}`, right: money(payment.amount) })
  }
  if (receipt.stage === 'pending') rows.push({ text: 'Anticipo para agendar (50%)', right: money(receipt.depositDue), style: 'highlight' })
  else if (receipt.stage === 'paid') rows.push({ text: 'Pagado completo ✓', style: 'highlight' })
  else rows.push({ text: 'Saldo pendiente', right: money(receipt.balance), style: 'highlight' })
  if (receipt.stage === 'pending') rows.push({ text: 'El 50% restante se cancela cuando su pedido esté listo, antes de enviárselo.', style: 'note' })
  else if (receipt.balance > 0) rows.push({ text: 'El saldo se cancela cuando su pedido esté listo, antes de enviárselo.', style: 'note' })
  return rows
}

const COLORS = { ink: '#2b2118', muted: '#7a6e63', line: '#ece4da', accent: '#2f9e5b', paper: '#ffffff', band: '#f6f1ea' }
const FONTS = {
  section: '600 26px system-ui, -apple-system, Segoe UI, sans-serif',
  strong: '600 34px system-ui, -apple-system, Segoe UI, sans-serif',
  normal: '400 32px system-ui, -apple-system, Segoe UI, sans-serif',
  muted: '400 27px system-ui, -apple-system, Segoe UI, sans-serif',
  note: '400 27px system-ui, -apple-system, Segoe UI, sans-serif',
  total: '700 38px system-ui, -apple-system, Segoe UI, sans-serif',
  highlight: '700 38px system-ui, -apple-system, Segoe UI, sans-serif',
}
const LINE = { section: 40, strong: 46, normal: 44, muted: 38, note: 38, total: 56, highlight: 56 }
const GAP_BEFORE = { section: 34, total: 14, highlight: 20, note: 16 }

function wrap(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/)
  const lines = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word } else line = next
  }
  if (line) lines.push(line)
  return lines.length ? lines : ['']
}

function loadImage(url, Image) {
  return new Promise(resolve => {
    if (!url || !Image) return resolve(null)
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = url
  })
}

/** Paint the receipt on a canvas (1080 px wide, sized to its content). */
export async function drawReceipt(canvas, receipt, money, { logoUrl, business = 'MagicArte', contact = '', Image = globalThis.Image } = {}) {
  const width = 1080
  const pad = 72
  const ctx = canvas.getContext('2d')
  const rows = receiptRows(receipt, money)
  const layout = []
  let y = 280
  for (const row of rows) {
    const style = row.style || 'normal'
    ctx.font = FONTS[style]
    const rightWidth = row.right ? ctx.measureText(row.right).width + 32 : 0
    const lines = wrap(ctx, row.text, width - pad * 2 - rightWidth)
    y += GAP_BEFORE[style] || 0
    layout.push({ row, style, lines, y })
    y += LINE[style] * lines.length
  }
  const height = y + 150
  canvas.width = width
  canvas.height = height

  ctx.fillStyle = COLORS.paper
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = COLORS.band
  ctx.fillRect(0, 0, width, 250)

  const logo = await loadImage(logoUrl, Image)
  if (logo) ctx.drawImage(logo, pad, 60, 110, 110)
  const textX = logo ? pad + 140 : pad
  ctx.fillStyle = COLORS.ink
  ctx.font = '700 46px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(business, textX, 110)
  ctx.font = '400 28px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillStyle = COLORS.muted
  ctx.fillText(`${receipt.title} ${receipt.number} · ${receiptDate(receipt.date)}`, textX, 158)

  ctx.font = '700 28px system-ui, -apple-system, Segoe UI, sans-serif'
  const badge = receipt.stageLabel
  const badgeWidth = ctx.measureText(badge).width + 44
  ctx.fillStyle = receipt.stage === 'pending' ? '#fde9c8' : '#d8f3e2'
  ctx.beginPath()
  ctx.roundRect?.(width - pad - badgeWidth, 186, badgeWidth, 48, 24)
  if (!ctx.roundRect) ctx.rect(width - pad - badgeWidth, 186, badgeWidth, 48)
  ctx.fill()
  ctx.fillStyle = receipt.stage === 'pending' ? '#8a5a00' : '#1f7a45'
  ctx.fillText(badge, width - pad - badgeWidth + 22, 220)

  for (const [index, { row, style, lines, y: top }] of layout.entries()) {
    if (style === 'section' && index > 0) {
      ctx.strokeStyle = COLORS.line
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(pad, top - 18)
      ctx.lineTo(width - pad, top - 18)
      ctx.stroke()
    }
    if (style === 'highlight') {
      ctx.fillStyle = receipt.stage === 'pending' ? '#fff4e0' : '#eaf7ef'
      ctx.fillRect(pad - 20, top - 4, width - pad * 2 + 40, LINE.highlight * lines.length + 12)
    }
    ctx.font = FONTS[style]
    ctx.fillStyle = style === 'muted' || style === 'note' ? COLORS.muted : style === 'section' ? COLORS.accent : COLORS.ink
    lines.forEach((line, lineIndex) => {
      const text = style === 'section' ? line.toUpperCase() : line
      ctx.fillText(text, pad, top + LINE[style] * (lineIndex + 1) - 12)
    })
    if (row.right) {
      const textWidth = ctx.measureText(row.right).width
      ctx.fillText(row.right, width - pad - textWidth, top + LINE[style] - 12)
    }
  }

  ctx.font = '400 26px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillStyle = COLORS.muted
  const footer = ['¡Gracias por su compra!', contact].filter(Boolean).join(' · ')
  ctx.fillText(footer, pad, height - 70)
  return canvas
}

/** Hand the image to the phone's share sheet (WhatsApp), or download it on desktop. */
export async function shareReceiptImage(blob, filename, environment = globalThis) {
  const { navigator, File } = environment
  const file = File ? new File([blob], filename, { type: 'image/png' }) : null
  if (file && navigator?.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename })
      return 'shared'
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled'
    }
  }
  const url = environment.URL.createObjectURL(blob)
  const link = environment.document.createElement('a')
  link.href = url
  link.download = filename
  environment.document.body.appendChild(link)
  link.click()
  environment.document.body.removeChild(link)
  ;(environment.setTimeout || setTimeout)(() => environment.URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}
