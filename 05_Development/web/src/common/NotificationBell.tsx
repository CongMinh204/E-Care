import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from '../api/common/notifications'
import { Icon } from '../components/Icon'
import { useI18n } from '../i18n/context'
import type { NotificationList } from '../types/notification'
import '../css/NotificationBell.css'

/** How often the unread count is refreshed while the page is open. */
const REFRESH_MS = 60_000

/** Header bell (UC-47 View Notifications): red dot when something is unread, list in a drop-down. */
export function NotificationBell() {
  const { t } = useI18n()
  const [data, setData] = useState<NotificationList | null>(null)
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  const reload = useCallback(() => {
    fetchNotifications()
      .then((list) => {
        setData(list)
        setFailed(false)
      })
      .catch(() => setFailed(true))
  }, [])

  useEffect(() => {
    reload()
    const timer = window.setInterval(reload, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [reload])

  // Close when clicking outside or pressing Escape.
  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggleOpen = () => {
    if (!open) reload()
    setOpen(!open)
  }

  const markOne = (id: number) => {
    setData((prev) => {
      if (!prev) return prev
      const item = prev.items.find((n) => n.notificationId === id)
      if (!item || item.read) return prev
      return {
        unreadCount: Math.max(0, prev.unreadCount - 1),
        items: prev.items.map((n) => (n.notificationId === id ? { ...n, read: true } : n)),
      }
    })
    markNotificationRead(id).catch(reload)
  }

  const markAll = () => {
    setData((prev) => (prev ? { unreadCount: 0, items: prev.items.map((n) => ({ ...n, read: true })) } : prev))
    markAllNotificationsRead().catch(reload)
  }

  const unread = data?.unreadCount ?? 0

  return (
    <div className="bell" ref={boxRef}>
      <button
        type="button"
        className="bell-button"
        aria-label={t('notification.title')}
        aria-expanded={open}
        onClick={toggleOpen}
      >
        <Icon name="bell" size={18} />
        {unread > 0 && <span className="bell-dot" aria-hidden="true" />}
      </button>

      {open && (
        <div className="bell-panel" role="dialog" aria-label={t('notification.title')}>
          <div className="bell-panel-head">
            <span>{t('notification.title')}</span>
            {unread > 0 && (
              <button type="button" className="bell-link" onClick={markAll}>
                {t('notification.markAllRead')}
              </button>
            )}
          </div>
          {data === null ? (
            <div className="bell-empty">{failed ? t('error.UNKNOWN') : t('common.loading')}</div>
          ) : data.items.length === 0 ? (
            <div className="bell-empty">{t('notification.empty')}</div>
          ) : (
            <ul className="bell-list">
              {data.items.map((n) => (
                <li key={n.notificationId}>
                  <button
                    type="button"
                    className={n.read ? 'bell-item' : 'bell-item unread'}
                    onClick={() => markOne(n.notificationId)}
                  >
                    <span className="bell-item-title">{n.title}</span>
                    {n.content && <span className="bell-item-content">{n.content}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
