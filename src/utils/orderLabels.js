// Delivery labels (4×2 and 4×6 inches) printed from the browser, shared by Pedidos and the calendar.
import { normalizePhone } from './phone.js'
import { escapePresentationHtml as escape, orderItemDetailLines } from './productPresentations.js'

export const LABEL_SIZES = ['4x2', '4x6']

const fmtPhone = (phone) => normalizePhone(phone).replace(/(.{4})/g, '$1-').replace(/-$/, '') || ''
const itemOptions = item => orderItemDetailLines(item).map(line => `<div class="item">${escape(line)}</div>`).join('')

function labelParts(order) {
  const items = (order.order_items || []).map(i =>
    `<div class="item">- ${escape(i.product_name)} <span class="qty">×${escape(i.quantity)}</span></div>${itemOptions(i)}`
  ).join('')
  const labelName = order.recipient_name || order.clients?.name || order.customer_name || ''
  const labelPhone = order.recipient_name ? (order.recipient_phone || order.customer_phone) : order.customer_phone
  return { items, labelName, labelPhone }
}

const TEMPLATES = {
  '4x2': {
    title: 'Etiquetas MagicArte',
    window: 'width=500,height=300',
    style: `  @page { size: 4in 2in; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; }
  .label {
    width: 4in; height: 2in; padding: 5px 10px;
    page-break-after: auto; overflow: hidden;
    display: flex; flex-direction: column;
  }
  .label:last-child { page-break-after: avoid; }
  .brand { text-align: center; font-size: 14px; font-weight: bold; letter-spacing: 1px; margin-bottom: 1px; }
  .spacer { height: 4px; }
  .customer { font-size: 13px; font-weight: bold; text-align: center; }
  .phone { font-size: 11px; text-align: center; }
  .divider { border-top: 1px solid #000; margin: 4px 0; }
  .items { margin-top: 2px; }
  .item { font-size: 12px; line-height: 1.4; }
  .qty { }
  .detail { font-size: 11px; text-align: center; margin-top: 1px; }
  .section-title { font-size: 10px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; text-align: center; }
  .footer-row { display: flex; align-items: center; justify-content: space-between; margin-top: auto; padding-top: 3px; }
  .thanks { font-size: 10px; font-style: italic; }
  .qr-wrap { text-align: center; flex-shrink: 0; }
  .qr-label { font-size: 7px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 1px; }
  .qr { width: 45px; height: 45px; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
`,
    label: order => {
      const { items, labelName, labelPhone } = labelParts(order)
      return `<div class="label">
        <div class="brand">MagicArte Nicaragua</div>
        <div class="spacer"></div>
        <div class="customer">${escape(labelName)}</div>
        ${labelPhone ? `<div class="phone">Telefono: ${escape(fmtPhone(labelPhone))}</div>` : ''}
        <div class="divider"></div>
        <div class="section-title">Productos</div>
        <div class="items">${items}</div>
        <div class="divider"></div>
        ${order.delivery_method === 'pickup'
          ? `<div class="detail">Recoger en Tienda</div>`
          : order.delivery_address
            ? `<div class="section-title">Dirección de Entrega</div><div class="detail">${escape(order.delivery_address)}</div>`
            : ''
        }
        <div class="footer-row">
          <div class="thanks">¡Gracias por su compra! ✨</div>
          <div class="qr-wrap">
            <div class="qr-label">Visítenos</div>
            <img class="qr" src="https://api.qrserver.com/v1/create-qr-code/?size=80x80&data=https://magicarte.net" alt="QR" />
          </div>
        </div>
      </div>`
    },
  },
  '4x6': {
    title: 'Etiquetas MagicArte 4x6',
    window: 'width=500,height=700',
    style: `  @page { size: 4in 6in; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; }
  .label {
    width: 4in; height: 6in; padding: 16px 20px;
    page-break-after: auto; overflow: hidden;
    display: flex; flex-direction: column; align-items: center;
  }
  .label:last-child { page-break-after: avoid; }
  .brand { text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 2px; }
  .tagline { text-align: center; font-size: 12px; font-style: italic; color: #555; margin-top: 2px; letter-spacing: 0.5px; }
  .customer { font-size: 20px; font-weight: bold; text-align: center; }
  .phone { font-size: 16px; text-align: center; margin-top: 4px; }
  .divider { border-top: 1px solid #000; margin: 10px 0; width: 100%; }
  .section-title { font-size: 13px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; text-align: center; margin-bottom: 6px; }
  .items { margin-top: 4px; width: 100%; }
  .item { font-size: 16px; line-height: 1.6; }
  .detail { font-size: 14px; text-align: center; margin-top: 4px; }
  .qr-section { text-align: center; margin-top: auto; padding-top: 12px; }
  .qr { width: 100px; height: 100px; }
  .qr-label { font-size: 11px; margin-top: 4px; letter-spacing: 0.5px; color: #333; }
  .thanks { font-size: 14px; font-style: italic; text-align: center; margin-top: 10px; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
`,
    label: order => {
      const { items, labelName, labelPhone } = labelParts(order)
      return `<div class="label">
        <div class="brand">MagicArte Nicaragua</div>
        <div class="tagline">Creaciones únicas en madera</div>
        <div class="divider"></div>
        <div class="customer">${escape(labelName)}</div>
        ${labelPhone ? `<div class="phone">Telefono: ${escape(fmtPhone(labelPhone))}</div>` : ''}
        <div class="divider"></div>
        <div class="section-title">Productos</div>
        <div class="items">${items}</div>
        <div class="divider"></div>
        ${order.delivery_method === 'pickup'
          ? `<div class="detail">Recoger en Tienda</div>`
          : order.delivery_address
            ? `<div class="section-title">Dirección de Entrega</div><div class="detail">${escape(order.delivery_address)}</div>`
            : ''
        }
        <div class="qr-section">
          <img class="qr" src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=https://magicarte.net" alt="QR" />
          <div class="qr-label">magicarte.net</div>
        </div>
        <div class="thanks">¡Gracias por su compra! ✨</div>
      </div>`
    },
  },
}

/** The whole printable page for some orders' labels in one size. */
export function labelDocument(orders, size) {
  const template = TEMPLATES[size]
  return `<!DOCTYPE html>
<html><head><title>${template.title}</title>
<style>
${template.style}</style></head><body>${orders.map(template.label).join('')}</body></html>`
}

/** Opens the labels in a new window and prints them; false when the browser blocked the window. */
export function printOrderLabels(orders, size, { open = (...args) => window.open(...args), schedule = run => setTimeout(run, 300) } = {}) {
  const win = open('', '_blank', TEMPLATES[size].window)
  if (!win) return false
  win.document.write(labelDocument(orders, size))
  win.document.close()
  schedule(() => win.print())
  return true
}
