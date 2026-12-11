import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import AdminLogin from '../components/AdminLogin'
import DeliveryRoute from '../components/DeliveryRoute'
import RouteLocationModal from '../components/RouteLocationModal'
import { supabase } from '../config/supabaseClient'
import { useBusiness } from '../context/BusinessContext'
import { fetchOrdersForBusiness, updateOrder } from '../data/orders'
import { nicaraguaToday } from '../utils/finance'
import { keepRouteDays, parseRouteOrder, routeRangeKeys } from '../utils/deliveryRoute'

// Google Maps Embed API key (free, unlimited); restrict it to this site's domain in Google Cloud.
const MAPS_EMBED_KEY = import.meta.env?.VITE_GOOGLE_MAPS_EMBED_KEY || ''

function readSaved(key) {
  try {
    return parseRouteOrder(localStorage.getItem(key))
  } catch {
    return {}
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // The route still works for this visit when storage is unavailable.
  }
}

/** The delivery route on its own page: home deliveries for today, tomorrow or the next 2 days. */
export default function DeliveryRoutePage() {
  const navigate = useNavigate()
  const { currentBusinessId, currentBusiness } = useBusiness()
  const [user, setUser] = useState(null)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [routeOrder, setRouteOrder] = useState(() => readSaved('deliveryRouteOrder'))
  const [hidden, setHidden] = useState(() => readSaved('deliveryRouteHidden'))
  const [editingLocation, setEditingLocation] = useState(null)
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

  const changeDay = (saved, setSaved, key) => (day, ids) => {
    const next = keepRouteDays({ ...saved, [day]: ids }, routeRangeKeys(today))
    setSaved(next)
    save(key, next)
  }

  const saveLocation = async (fields) => {
    const order = editingLocation
    const { error } = await updateOrder(order.id, fields)
    if (error) {
      toast.error('No se pudo guardar la dirección: ' + error.message)
      return
    }
    setOrders(orders.map(row => (row.id === order.id ? { ...row, ...fields } : row)))
    setEditingLocation(null)
    toast.success(`Dirección de #${order.order_number} guardada`)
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
      <div className='max-w-3xl mx-auto space-y-4 px-4'>
        <div className='admin-page-header rounded-2xl bg-white p-4 shadow-soft sm:p-5'>
          <h1 className='text-xl font-bold text-gray-800'>Ruta de entregas</h1>
          <p className='mt-0.5 text-xs text-gray-400'>Pedidos a domicilio confirmados, en proceso o listos · {currentBusiness?.name}</p>
        </div>
        {loading ? (
          <p className='py-12 text-center text-gray-600'>Cargando pedidos...</p>
        ) : (
          <DeliveryRoute
            orders={orders}
            today={today}
            routeOrder={routeOrder}
            onRouteOrderChange={changeDay(routeOrder, setRouteOrder, 'deliveryRouteOrder')}
            hidden={hidden}
            onHiddenChange={changeDay(hidden, setHidden, 'deliveryRouteHidden')}
            onOpen={order => navigate(`/admin/${currentBusiness.slug}/orders?order=${order.id}`)}
            mapsKey={MAPS_EMBED_KEY}
            onEditLocation={setEditingLocation}
          />
        )}
        {editingLocation && (
          <RouteLocationModal key={editingLocation.id} order={editingLocation} onSave={saveLocation} onClose={() => setEditingLocation(null)} />
        )}
      </div>
    </div>
  )
}
