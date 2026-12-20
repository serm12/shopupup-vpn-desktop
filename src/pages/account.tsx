import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded'
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import SyncRoundedIcon from '@mui/icons-material/SyncRounded'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { openUrl } from '@tauri-apps/plugin-opener'
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { BasePage } from '@/components/base'
import { errorDetail, showNotice } from '@/services/notice-service'
import {
  PANEL_URL,
  type XboardAuth,
  XboardError,
  clearXboardAuth,
  getXboardQuickLoginUrl,
  loadXboardAuth,
  syncXboardSubscription,
  xboardLogin,
} from '@/services/xboard'

const BRAND_NAME = 'ShopUpUp'

const openExternal = async (url: string) => {
  try {
    await openUrl(url)
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

interface LoginCardProps {
  notice: string | null
  onLoggedIn: (auth: XboardAuth) => Promise<void>
  onOpenPanel: (hash: string) => void
}

const LoginCard = ({ notice, onLoggedIn, onOpenPanel }: LoginCardProps) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('请输入邮箱和密码')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const auth = await xboardLogin(email.trim(), password)
      setPassword('')
      await onLoggedIn(auth)
    } catch (err) {
      setError(err instanceof XboardError ? err.message : errorDetail(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Box
      sx={{
        height: '100%',
        minHeight: 'calc(100vh - 96px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
      }}
    >
      <Paper
        component="form"
        onSubmit={handleSubmit}
        elevation={0}
        sx={{
          width: '100%',
          maxWidth: 380,
          p: 4,
          borderRadius: 3,
          border: (theme) => `1px solid ${theme.palette.divider}`,
        }}
      >
        <Stack spacing={2}>
          <Box sx={{ textAlign: 'center' }}>
            <Typography variant="h5" sx={{ fontWeight: 700 }}>
              {BRAND_NAME}
            </Typography>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mt: 0.5 }}
            >
              登录后自动导入并启用你的订阅
            </Typography>
          </Box>

          {notice && <Alert severity="info">{notice}</Alert>}
          {error && <Alert severity="error">{error}</Alert>}

          <TextField
            label="邮箱"
            type="email"
            size="small"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={submitting}
            fullWidth
          />
          <TextField
            label="密码"
            type="password"
            size="small"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={submitting}
            fullWidth
          />
          <Button
            type="submit"
            variant="contained"
            disabled={submitting}
            startIcon={
              submitting ? <CircularProgress size={16} color="inherit" /> : null
            }
          >
            {submitting ? '正在登录并同步订阅…' : '登录'}
          </Button>

          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'center' }}
          >
            <Link
              component="button"
              type="button"
              variant="body2"
              onClick={() => onOpenPanel('#/register')}
            >
              注册账号
            </Link>
            <Link
              component="button"
              type="button"
              variant="body2"
              onClick={() => onOpenPanel('#/forget-password')}
            >
              忘记密码
            </Link>
          </Stack>
        </Stack>
      </Paper>
    </Box>
  )
}

interface AccountPanelKeepAliveProps {
  active: boolean
}

export const AccountPanelKeepAlive = ({
  active,
}: AccountPanelKeepAliveProps) => {
  const { t } = useTranslation()
  const [hasActivated, setHasActivated] = useState(active)
  const [auth, setAuth] = useState<XboardAuth | null>(() => loadXboardAuth())
  const [loginNotice, setLoginNotice] = useState<string | null>(null)
  // Logged-out users may open the web panel to register / reset their password.
  const [guestPanelHash, setGuestPanelHash] = useState<string | null>(null)
  const [panelSrc, setPanelSrc] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [noPlan, setNoPlan] = useState(false)
  const syncingRef = useRef(false)

  if (active && !hasActivated) {
    setHasActivated(true)
  }

  const handleLogout = useCallback((reason?: string) => {
    clearXboardAuth()
    setAuth(null)
    setPanelSrc(null)
    setNoPlan(false)
    setLoginNotice(reason ?? null)
  }, [])

  const runSync = useCallback(
    async (current: XboardAuth, silent: boolean) => {
      if (syncingRef.current) return
      syncingRef.current = true
      setSyncing(true)
      try {
        const result = await syncXboardSubscription(current)
        setNoPlan(result === 'no-plan')
        if (!silent) {
          if (result === 'synced') {
            showNotice.success('订阅已同步并启用')
          } else {
            showNotice.info('当前账号还没有可用套餐，购买后点击「同步订阅」即可')
          }
        }
      } catch (err) {
        if (err instanceof XboardError && err.isUnauthorized) {
          handleLogout('登录已过期，请重新登录')
          return
        }
        console.warn('[ShopUpUp] 同步订阅失败:', err)
        showNotice.error(`同步订阅失败：${errorDetail(err)}`)
      } finally {
        syncingRef.current = false
        setSyncing(false)
      }
    },
    [handleLogout],
  )

  /** Log the embedded web panel in as the current user via a one-time link. */
  const loadPanelForAuth = useCallback(
    async (current: XboardAuth) => {
      setLoading(true)
      try {
        const url = await getXboardQuickLoginUrl(current)
        setPanelSrc(url || PANEL_URL)
      } catch (err) {
        if (err instanceof XboardError && err.isUnauthorized) {
          handleLogout('登录已过期，请重新登录')
          return
        }
        setPanelSrc(PANEL_URL)
      }
      setReloadKey((k) => k + 1)
    },
    [handleLogout],
  )

  // Restore the session on first activation: refresh subscription + panel login.
  const restoredRef = useRef(false)
  useEffect(() => {
    if (!hasActivated || restoredRef.current) return
    restoredRef.current = true
    const saved = loadXboardAuth()
    if (!saved) return
    void loadPanelForAuth(saved)
    void runSync(saved, true)
  }, [hasActivated, loadPanelForAuth, runSync])

  // A user without a plan may buy one in the panel; re-check when they come back.
  const wasActiveRef = useRef(active)
  useEffect(() => {
    const becameActive = active && !wasActiveRef.current
    wasActiveRef.current = active
    if (becameActive && auth && noPlan) {
      void runSync(auth, true)
    }
  }, [active, auth, noPlan, runSync])

  const handleLoggedIn = useCallback(
    async (next: XboardAuth) => {
      setAuth(next)
      setLoginNotice(null)
      setGuestPanelHash(null)
      await Promise.all([loadPanelForAuth(next), runSync(next, false)])
    },
    [loadPanelForAuth, runSync],
  )

  const handleRefresh = useCallback(() => {
    setLoading(true)
    setReloadKey((k) => k + 1)
  }, [])

  const handleOpenExternal = useCallback(async () => {
    let url = PANEL_URL
    if (auth) {
      try {
        url = (await getXboardQuickLoginUrl(auth)) || PANEL_URL
      } catch {
        url = PANEL_URL
      }
    }
    await openExternal(url)
  }, [auth])

  if (!hasActivated) {
    return null
  }

  const showPanel = !!auth || guestPanelHash !== null
  const iframeSrc = auth
    ? (panelSrc ?? PANEL_URL)
    : `${PANEL_URL}/${guestPanelHash ?? ''}`

  return (
    <Box
      sx={{
        display: active ? 'block' : 'none',
        width: '100%',
        height: '100%',
      }}
    >
      <BasePage
        full
        title={t('layout.components.navigation.tabs.account')}
        contentStyle={{ height: '100%', padding: 0, overflow: 'hidden' }}
        header={
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {auth && (
              <>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  noWrap
                  sx={{ maxWidth: 180 }}
                  title={auth.email}
                >
                  {auth.email}
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={syncing}
                  startIcon={
                    syncing ? (
                      <CircularProgress size={14} />
                    ) : (
                      <SyncRoundedIcon fontSize="small" />
                    )
                  }
                  onClick={() => void runSync(auth, false)}
                >
                  同步订阅
                </Button>
              </>
            )}
            {!auth && guestPanelHash !== null && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => setGuestPanelHash(null)}
              >
                返回登录
              </Button>
            )}
            {showPanel && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<RefreshRoundedIcon fontSize="small" />}
                onClick={handleRefresh}
              >
                {t('shared.actions.refresh', { defaultValue: '刷新' })}
              </Button>
            )}
            <Button
              size="small"
              variant="contained"
              startIcon={<OpenInNewRoundedIcon fontSize="small" />}
              onClick={() => void handleOpenExternal()}
            >
              {t('layout.components.navigation.tabs.accountOpenExternal', {
                defaultValue: '浏览器打开 / 支付',
              })}
            </Button>
            {auth && (
              <Button
                size="small"
                color="inherit"
                startIcon={<LogoutRoundedIcon fontSize="small" />}
                onClick={() => handleLogout()}
              >
                退出
              </Button>
            )}
          </Stack>
        }
      >
        {!showPanel ? (
          <LoginCard
            notice={loginNotice}
            onLoggedIn={handleLoggedIn}
            onOpenPanel={(hash) => {
              setLoading(true)
              setGuestPanelHash(hash)
            }}
          />
        ) : (
          <Box
            sx={{
              position: 'relative',
              width: '100%',
              height: '100%',
              minHeight: 'calc(100vh - 96px)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {!auth && (
              <Alert severity="info" sx={{ borderRadius: 0 }}>
                注册完成后，点击右上角「返回登录」，在软件中登录即可自动导入订阅。
              </Alert>
            )}
            {auth && noPlan && (
              <Alert severity="warning" sx={{ borderRadius: 0 }}>
                当前账号还没有可用套餐，购买或续费后点击「同步订阅」即可自动导入。
              </Alert>
            )}
            {loading && (
              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                  zIndex: 1,
                }}
              >
                <CircularProgress size={28} />
              </Box>
            )}
            <Box
              component="iframe"
              key={`${auth ? 'user' : 'guest'}-${reloadKey}`}
              src={iframeSrc}
              title="ShopUpUp Account"
              allow="clipboard-read; clipboard-write"
              onLoad={() => setLoading(false)}
              sx={{
                width: '100%',
                flex: 1,
                border: 'none',
                display: 'block',
              }}
            />
          </Box>
        )}
      </BasePage>
    </Box>
  )
}

const AccountPage = () => null

export default AccountPage
