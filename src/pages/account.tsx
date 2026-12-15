import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import { Box, Button, CircularProgress, Stack } from '@mui/material'
import { openUrl } from '@tauri-apps/plugin-opener'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BasePage } from '@/components/base'

const PANEL_URL =
  (import.meta.env.VITE_XBOARD_PANEL_URL as string | undefined)?.trim() ||
  'https://xboard.shopupup.com'

interface AccountPanelKeepAliveProps {
  active: boolean
}

export const AccountPanelKeepAlive = ({
  active,
}: AccountPanelKeepAliveProps) => {
  const { t } = useTranslation()
  const [hasActivated, setHasActivated] = useState(active)
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (active && !hasActivated) {
      setHasActivated(true)
    }
  }, [active, hasActivated])

  const handleRefresh = useCallback(() => {
    setLoading(true)
    setReloadKey((k) => k + 1)
  }, [])

  const handleOpenExternal = useCallback(async () => {
    try {
      await openUrl(PANEL_URL)
    } catch {
      window.open(PANEL_URL, '_blank', 'noopener,noreferrer')
    }
  }, [])

  if (!hasActivated) {
    return null
  }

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
            <Button
              size="small"
              variant="outlined"
              startIcon={<RefreshRoundedIcon fontSize="small" />}
              onClick={handleRefresh}
            >
              {t('shared.actions.refresh', { defaultValue: '刷新' })}
            </Button>
            <Button
              size="small"
              variant="contained"
              startIcon={<OpenInNewRoundedIcon fontSize="small" />}
              onClick={handleOpenExternal}
            >
              {t('layout.components.navigation.tabs.accountOpenExternal', {
                defaultValue: '浏览器打开 / 支付',
              })}
            </Button>
          </Stack>
        }
      >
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
            key={reloadKey}
            src={PANEL_URL}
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
      </BasePage>
    </Box>
  )
}

const AccountPage = () => null

export default AccountPage
