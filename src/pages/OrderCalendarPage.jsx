import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import AdminLogin from '../components/AdminLogin'
import OrderCalendar from '../components/OrderCalendar'
import OrderCalendarModal from '../components/OrderCalendarModal'
import { supabase } from '../config/supabaseClient'
import { useBusiness } from '../context/BusinessContext'
import { fetchOrdersForBusiness, updateOrder } from '../data/orders'
import { addDays, longDateLabel, nicaraguaToday } from '../utils/finance'
import { parseHiddenTones } from '../utils/orderCalendar'
import { printOrderLabels } from '../utils/orderLabels'

const HIDDEN_TONES_KEY = 'calendarHiddenTones'

function readHiddenTones() {
  try {
    return parseHiddenTones(localStorage.getItem(HIDDEN_TONES_KEY))
  } catch {
    return []
  }
}

/** Every order on its exact delivery date, a month at a time. */
export default function OrderCalendarPage() {
  const navigate = useNavigate()
  const { currentBusinessId, currentBusiness } = useBusiness()
  const [user, setUser] = useState(null)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(() => nicaraguaToday().slice(0, 7))
  const [viewingId, setViewingId] = useState(null)
  const [hiddenTones, setHiddenTones] = useState(readHiddenTones)
  const [week, setWeek] = useState(null)
  const [selectedIds, setSelectedIds] = useState(null)
  const today = nicaraguaToday()
  const viewing = viewingId == null ? null : orders.find(order => order.id === viewingId)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user: authUser } }) => {
      setUser(authUser)
      setCheckingAuth(false)
    })
  }, [])

  useEffect(() => {
    if (!user || !currentBusinessId) return
    let active = true
    setLoading(true)
    fetchOrdersForBusiness(currentBusinessId).then(({ data, error }) => {
      if (!active) return
      if (error) toast.error('Error al cargar pedidos: ' + error.message)
      else setOrders(data || [])
      setLoading(false)
    })
    return () => { active = false }
  }, [user, currentBusinessId])

  const moveOrder = async (order, day) => {
    const before = orders
    setOrders(orders.map(row => (row.id === order.id ? { ...row, estimated_delivery_date: day } : row)))
    const { error } = await updateOrder(order.id, { estimated_delivery_date: day })
    if (error) {
      setOrders(before)
      toast.error(`No se pudo cambiar la fecha de #${order.order_number}: ${error.message}`)
      return
    }
    toast.success(`#${order.order_number} ahora se entrega el ${longDateLabel(day)}`)
  }

  // A week belongs to the month of its Thursday, so going back to the month shows most of its days.
  const printLabels = (chosen, size) => {
    if (!printOrderLabels(chosen, size)) toast.error('El navegador bloqueó la ventana de impresión. Permita las ventanas emergentes e intente de nuevo.')
  }

  const changeWeek = (start) => {
    setWeek(start)
    if (start) setMonth(addDays(start, 3).slice(0, 7))
  }

  const changeHiddenTones = (next) => {
    setHiddenTones(next)
    try {
      localStorage.setItem(HIDDEN_TONES_KEY, JSON.stringify(next))
    } catch {
      // The filter still applies for this visit when storage is unavailable.
    }
  }

  if (checkingAuth) {
    return (
      <div className='min-h-screen bg-gray-50 flex items-center justify-center'>
        <p className='text-gray-600'>Verificando autenticación...</p>
      </div>
    )
  }

  if (!user) return <AdminLogin onLogin={userData => setUser(userData)} />

  return (
    <div className='min-h-screen bg-gray-50 py-6'>
      <div className='max-w-6xl mx-auto space-y-4 px-4'>
        <div className='admin-page-header rounded-2xl bg-white p-4 shadow-soft sm:p-5'>
          <h1 className='text-xl font-bold text-gray-800'>Calendario de entregas</h1>
          <p className='mt-0.5 text-xs text-gray-400'>Cada pedido en su fecha de entrega · {currentBusiness?.name}</p>
        </div>
        {loading ? (
          <p className='py-12 text-center text-gray-600'>Cargando pedidos...</p>
        ) : (
          <OrderCalendar
            orders={orders}
            today={today}
            month={month}
            onMonthChange={setMonth}
            onMoveOrder={moveOrder}
            week={week}
            onWeekChange={changeWeek}
            selectedIds={selectedIds}
            onSelectedIdsChange={setSelectedIds}
            onPrintLabels={printLabels}
            hiddenTones={hiddenTones}
            onHiddenTonesChange={changeHiddenTones}
            onOpen={order => setViewingId(order.id)}
          />
        )}
        {viewing && (
          <OrderCalendarModal
            order={viewing}
            today={today}
            onClose={() => setViewingId(null)}
            onOpenFull={order => navigate(`/admin/${currentBusiness.slug}/orders?order=${order.id}`)}
          />
        )}
      </div>
    </div>
  )
}
