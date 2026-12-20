// ShopUpUp: Xboard panel client — native login, subscription auto-import and
// quick-login for the embedded panel iframe.
import { fetch } from '@tauri-apps/plugin-http'

import { importProfile } from '@/services/cmds'
import { fetchProfilesIntoCache, selectProfile } from '@/services/profiles'

export const PANEL_URL = (
  (import.meta.env.VITE_XBOARD_PANEL_URL as string | undefined)?.trim() ||
  'https://xboard.shopupup.com'
).replace(/\/+$/, '')

const AUTH_STORAGE_KEY = 'shopupup.xboard.auth'
/** Subscription auto-update interval in minutes. */
const SUBSCRIPTION_UPDATE_INTERVAL = 360

export interface XboardAuth {
  authData: string
  email: string
}

export interface XboardSubscribeInfo {
  email?: string
  plan_id?: number | null
  expired_at?: number | null
  subscribe_url?: string | null
}

export class XboardError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'XboardError'
    this.status = status
  }

  get isUnauthorized() {
    return this.status === 401 || this.status === 403
  }
}

export const loadXboardAuth = (): XboardAuth | null => {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<XboardAuth>
    return parsed.authData && parsed.email
      ? { authData: parsed.authData, email: parsed.email }
      : null
  } catch {
    return null
  }
}

export const saveXboardAuth = (auth: XboardAuth) => {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth))
}

export const clearXboardAuth = () => {
  localStorage.removeItem(AUTH_STORAGE_KEY)
}

interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: Record<string, unknown>
  auth?: XboardAuth | null
}

async function request<T>(path: string, options: RequestOptions = {}) {
  const { method = 'GET', body, auth } = options
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': 'zh-CN',
  }
  if (body) headers['Content-Type'] = 'application/json'
  if (auth) headers.Authorization = auth.authData

  const response = await fetch(`${PANEL_URL}/api/v1${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })

  const json = (await response.json().catch(() => null)) as {
    status?: string
    message?: string
    data?: T
  } | null

  if (!response.ok || json?.status === 'fail') {
    throw new XboardError(
      json?.message || `请求失败 (HTTP ${response.status})`,
      response.status,
    )
  }
  return json?.data as T
}

export async function xboardLogin(email: string, password: string) {
  const data = await request<{ auth_data?: string }>('/passport/auth/login', {
    method: 'POST',
    body: { email, password },
  })
  if (!data?.auth_data) {
    throw new XboardError('登录失败：未返回登录凭证', 500)
  }
  const auth: XboardAuth = { authData: data.auth_data, email }
  saveXboardAuth(auth)
  return auth
}

export const getXboardSubscribe = (auth: XboardAuth) =>
  request<XboardSubscribeInfo>('/user/getSubscribe', { auth })

/** One-time URL that logs the panel web page in as the current user. */
export const getXboardQuickLoginUrl = (
  auth: XboardAuth,
  redirect = 'dashboard',
) =>
  request<string>('/user/getQuickLoginUrl', {
    method: 'POST',
    auth,
    body: { redirect },
  })

const normalizeSubscriptionUrl = (url: string) => {
  try {
    const parsed = new URL(url.trim())
    parsed.searchParams.delete('flag')
    parsed.hash = ''
    return parsed.toString().replace(/\/+$/, '')
  } catch {
    return url.trim().replace(/\/+$/, '')
  }
}

export type SyncResult = 'synced' | 'no-plan'

/**
 * Import (or refresh, if already imported) the user's subscription and make it
 * the active profile. The backend de-duplicates by subscription URL.
 */
export async function syncXboardSubscription(
  auth: XboardAuth,
): Promise<SyncResult> {
  const info = await getXboardSubscribe(auth)
  const url = info?.subscribe_url?.trim()
  if (!url || !info?.plan_id) return 'no-plan'

  try {
    await importProfile(url, {
      with_proxy: false,
      self_proxy: false,
      update_interval: SUBSCRIPTION_UPDATE_INTERVAL,
    })
  } catch (directError) {
    console.warn('[ShopUpUp] 直连导入订阅失败，尝试通过代理:', directError)
    await importProfile(url, {
      with_proxy: false,
      self_proxy: true,
      update_interval: SUBSCRIPTION_UPDATE_INTERVAL,
    })
  }

  const profiles = await fetchProfilesIntoCache()
  const target = normalizeSubscriptionUrl(url)
  const item = profiles?.items?.find(
    (it) =>
      it?.type === 'remote' &&
      !!it.url &&
      normalizeSubscriptionUrl(it.url) === target,
  )
  if (item?.uid && profiles?.current !== item.uid) {
    selectProfile(item.uid, false, profiles?.current)
  }
  return 'synced'
}
