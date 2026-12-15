import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import { Box, Button, Stack } from '@mui/material'
import { openUrl } from '@tauri-apps/plugin-opener'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BasePage } from '@/components/base'

const PANEL_URL =
  (import.meta.env.VITE_XBOARD_PANEL_URL as string | undefined)?.trim() ||
  'https://xboard.shopupup.com'

const AccountPage = () => {
  const { t } = useTranslation()
  const [reloadKey, setReloadKey] = useState(0)

  const handleRefresh = useCallback(() => {
    setReloadKey((k) => k + 1)
  }, [])

  const handleOpenExternal = useCallback(async () => {
    try {
      await openUrl(PANEL_URL)
    } catch {
      window.open(PANEL_URL, '_blank', 'noopener,noreferrer')
    }
  }, [])

  return (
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
          width: '100%',
          height: '100%',
          minHeight: 'calc(100vh - 96px)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box
          component="iframe"
          key={reloadKey}
          src={PANEL_URL}
          title="ShopUpUp Account"
          allow="clipboard-read; clipboard-write"
          sx={{
            width: '100%',
            flex: 1,
            border: 'none',
            display: 'block',
          }}
        />
      </Box>
    </BasePage>
  )
}

export default AccountPage
