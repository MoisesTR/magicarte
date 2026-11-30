// Several machines can be watched as one goal: their monthly amounts add up,
// while the business receipts that pay for them are counted only once.

const toCents = (value) => Math.round(Number(value || 0) * 100)

/** Machines in catalog order whose ids are selected, combined into one goal; null when none. */
export function combineMachineGoals(machines = [], selectedIds = []) {
  const wanted = new Set(selectedIds)
  const selected = machines.filter((machine) => wanted.has(machine.id))
  if (selected.length === 0) return null

  const businesses = new Map()
  for (const machine of selected) {
    for (const link of machine.business_machine_links || []) {
      if (link.businesses && !businesses.has(link.businesses.id)) businesses.set(link.businesses.id, link.businesses)
    }
  }

  const cycleDay = selected[0].cycle_day
  return {
    machines: selected,
    target: selected.reduce((sum, machine) => sum + toCents(machine.monthly_amount), 0) / 100,
    cycleDay,
    mixedCycleDays: selected.some((machine) => machine.cycle_day !== cycleDay),
    businesses: [...businesses.values()],
  }
}

/** Restore a saved selection (a JSON list, or the earlier single id), keeping only existing machines. */
export function parseStoredMachineSelection(raw, machineIds = []) {
  if (!raw) return []
  let ids
  try {
    ids = JSON.parse(raw)
  } catch {
    ids = [raw]
  }
  if (typeof ids === 'string') ids = [ids]
  if (!Array.isArray(ids)) return []
  const known = new Set(machineIds)
  return [...new Set(ids)].filter((id) => known.has(id))
}
