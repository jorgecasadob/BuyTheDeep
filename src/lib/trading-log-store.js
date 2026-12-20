/**
 * Trading journal data access
 *
 * Uses the active Supabase session for paginated reads and user-scoped writes. Database row-level
 * security remains the final ownership boundary.
 */

import { getAuthClient } from './auth-client.js'

export const TRADE_FIELDS =
  'id,symbol,opened_on,closed_on,return_pct,target_pct,origin,practice,share_outcome,created_at'
const PAGE_SIZE = 200
const LIMIT = 2000

function checked(result, fallback) {
  if (result.error) {
    // Don't display provider or database diagnostics that may contain data.
    if (['42P01', 'PGRST205', 'PGRST204'].includes(result.error.code)) {
      throw new Error(
        'The Trading Log database is not configured yet. Ask the project owner to apply the migration.',
      )
    }
    throw new Error(fallback)
  }
  return result.data
}
export function createTradingLogStore(getClient = getAuthClient) {
  async function getOwnedClient(userId) {
    if (!userId) throw new Error('Sign in to access your trading log.')
    const client = await getClient()
    const { data, error } = await client.auth.getSession()
    if (error || data?.session?.user?.id !== userId)
      throw new Error('Your session changed. Sign in again.')
    return client
  }
  return {
    async list(userId) {
      const rows = []
      for (let offset = 0; offset < LIMIT; offset += PAGE_SIZE) {
        const table = (await getOwnedClient(userId)).from('trading_log')
        const data = checked(
          await table
            .select(TRADE_FIELDS)
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(offset, offset + PAGE_SIZE - 1),
          'Unable to load your trading log.',
        )
        if (!Array.isArray(data)) throw new Error('Unable to load your trading log.')
        rows.push(...data)
        if (data.length < PAGE_SIZE) return { rows, limited: false }
      }
      return { rows, limited: true }
    },
    async open(userId, entry) {
      const table = (await getOwnedClient(userId)).from('trading_log')
      // user_id is set from auth.uid() by Postgres, never browser input.
      return checked(
        await table.insert(entry).select(TRADE_FIELDS).single(),
        'Unable to save the position.',
      )
    },
    async update(userId, id, fields, { onlyOpen = false } = {}) {
      const table = (await getOwnedClient(userId)).from('trading_log')
      let query = table.update(fields).eq('user_id', userId).eq('id', id)
      if (onlyOpen) query = query.is('closed_on', null)
      return checked(
        await query.select(TRADE_FIELDS).single(),
        'Unable to update this position. Refresh the log and retry.',
      )
    },
    async remove(userId, id) {
      const table = (await getOwnedClient(userId)).from('trading_log')
      return checked(
        await table.delete().eq('user_id', userId).eq('id', id).select('id').single(),
        'Unable to remove the position.',
      )
    },
  }
}
export const tradingLogStore = createTradingLogStore()
