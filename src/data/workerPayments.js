// Data-access layer for daily pay to helpers. Business scoping/stamping live here.

import { supabase } from '../config/supabaseClient'
import { TABLE } from '../utils/constants'

/** Every payment to helpers of a business, newest first. */
export function fetchWorkerPayments(businessId) {
  return supabase
    .from(TABLE.WORKER_PAYMENTS)
    .select('id, worker_name, amount, paid_on, note, created_at')
    .eq('business_id', businessId)
    .order('paid_on', { ascending: false })
    .order('created_at', { ascending: false })
}

/** Record a payment to a helper, stamping the owning business. Returns the row. */
export function addWorkerPayment(payment, businessId) {
  return supabase.from(TABLE.WORKER_PAYMENTS).insert([{ ...payment, business_id: businessId }]).select()
}

/** Remove a payment recorded by mistake. */
export function deleteWorkerPayment(id) {
  return supabase.from(TABLE.WORKER_PAYMENTS).delete().eq('id', id)
}
