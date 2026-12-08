import { useI18n } from '../i18n/context'

/** Placeholder body for screens that are not built yet. */
export function ComingSoon() {
  const { t } = useI18n()
  return <div className="card coming-soon">{t('common.comingSoon')}</div>
}
