import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import AdminLogin from '../components/AdminLogin'
import OrderCalendar from '../components/OrderCalendar'
import { supabase } from '../config/supabaseClient'
import { useBusiness } from '../context/BusinessContext'
import { fetchOrdersForBusiness } from '../data/orders'
import { nicaraguaToday } from '../utils/finance'

/** Every order on its exact delivery date, a month at a time. */
export default function OrderCalendarPage() {
  const navigate = useNavigate()
  const { currentBusinessId, currentBusiness } = useBusiness()
  const [user, setUser] = useState(null)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(() => nicaraguaToday().slice(0, 7))
  const today = nicaraguaToday()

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
            onOpen={order => navigate(`/admin/${currentBusiness.slug}/orders?order=${order.id}`)}
          />
        )}
      </div>
    </div>
  )
}
