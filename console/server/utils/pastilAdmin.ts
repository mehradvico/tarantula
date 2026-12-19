import { createHash, randomBytes } from 'node:crypto'

const accountOrigin = 'https://api.pastil.pet'

interface Grant { controller: string; action: string }
type Envelope<T> = { isSuccess?: boolean; data?: T }

export async function pastilAdminRequest<T>(
  bearer: string, path: string, method: 'GET' | 'POST' | 'PUT' = 'GET',
  input?: { query?: Record<string, number | string | boolean>; body?: Record<string, unknown> },
) {
  try {
    return await $fetch<T>(`${accountOrigin}${path}`, {
      method, ...input, headers: { Authorization: `Bearer ${bearer}` },
      redirect: 'error', retry: 0, timeout: method === 'POST' ? 45_000 : 10_000,
    })
  } catch (failure) {
    const status = (failure as { statusCode?: number }).statusCode
    throw createError({
      statusCode: status === 401 || status === 403 || status === 404 || status === 429 ? status : 502,
      statusMessage: status === 401 ? 'pastil_admin_session_expired' : status === 403 ? 'pastil_permission_denied' : 'pastil_admin_unavailable',
    })
  }
}

export async function pastilPermissions(bearer: string) {
  const result = await pastilAdminRequest<Envelope<{ isFullAccess?: boolean; canLoginToTarantula?: boolean; items?: Grant[] }>>(
    bearer, '/api/EndUser/PermissionMenu/Actions',
  )
  if (!result?.isSuccess || !result.data) throw createError({ statusCode: 502, statusMessage: 'pastil_permissions_unavailable' })
  return result.data
}

export function hasPastilAction(grants: Awaited<ReturnType<typeof pastilPermissions>>, controller: string, action: string) {
  return grants.isFullAccess === true || Array.isArray(grants.items) && grants.items.some(item =>
    item?.controller?.toLowerCase() === controller.toLowerCase() && item?.action?.toLowerCase() === action.toLowerCase())
}

export async function pastilPost<T>(path: string, body: Record<string, unknown>, bearer?: string) {
  try {
    return await $fetch<T>(`${accountOrigin}${path}`, {
      method: 'POST', body, headers: bearer ? { Authorization: `Bearer ${bearer}` } : undefined,
      redirect: 'error', retry: 0, timeout: 8000,
    })
  } catch (failure) {
    const status = (failure as { statusCode?: number }).statusCode
    if (status === 429) throw createError({ statusCode: 429, statusMessage: 'admin_login_throttled' })
    if (status === 400 || status === 401 || status === 403) throw createError({ statusCode: 401, statusMessage: 'admin_login_denied' })
    throw createError({ statusCode: 503, statusMessage: 'pastil_auth_unavailable' })
  }
}

export async function verifyPastilAdmin(token: string, audience: string, profile?: { firstName?: string; lastName?: string }) {
  let grants: Awaited<ReturnType<typeof pastilPermissions>> | undefined
  try {
    grants = await pastilPermissions(token)
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode !== 404) throw error
  }
  if (grants?.canLoginToTarantula === true) {
    const name = [profile?.firstName, profile?.lastName].filter(item => typeof item === 'string').join(' ').trim()
    return name.slice(0, 100) || 'کاربر پنل'
  }
  if (grants?.canLoginToTarantula === false) throw createError({ statusCode: 401, statusMessage: 'admin_login_denied' })
  // Older providers are compatible with the original SuperAdmin SSO contract.
  const verifier = randomBytes(32).toString('base64url')
  const state = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier, 'ascii').digest('base64url')
  const issued = await pastilPost<{ code?: string }>('/api/Admin/tarantula-sso/issue', { state, challenge }, token)
  if (!issued?.code || !/^[A-Za-z0-9_-]{43}$/.test(issued.code)) throw createError({ statusCode: 503, statusMessage: 'pastil_auth_unavailable' })
  const verified = await pastilPost<{ uid?: number; name?: string; superAdmin?: boolean }>(
    '/api/tarantula-sso/redeem', { code: issued.code, state, verifier, audience },
  )
  if (!verified?.superAdmin || !Number.isSafeInteger(verified.uid) || !verified.uid || verified.uid < 1
    || typeof verified.name !== 'string' || !verified.name.trim()) throw createError({ statusCode: 401, statusMessage: 'admin_login_denied' })
  return verified.name.trim().slice(0, 100)
}
