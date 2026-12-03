import { Check, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { formatHm, formatXu } from '../../data/format'
import { usePlayer } from '../../data/hooks'
import { useCyber } from '../../data/store'
import type { Language } from '../../data/types'
import { WalletTxRow } from '../../domain'
import { ContentPanel, PageHead } from '../../layout/DashboardLayout'
import { Button, Card, CardBody, CardHeader, Field, ListRow, Notice, Tabs, TextInput, cn } from '../../ui'
import { t } from './i18n'

/** Lịch sử phiên chơi (NetSessions → indexer) và giao dịch ví của khách. */
export function PlayerHistory() {
  const { player, walletTx, language } = usePlayer()
  const { state } = useCyber()
  const sessions = state.sessions.filter((s) => s.memberId === player.id)
  const [tab, setTab] = useState<'sessions' | 'wallet'>('sessions')
  return (
    <ContentPanel>
      <PageHead title={t(language, 'history')}>
        <Tabs
          items={[
            { value: 'sessions', label: 'Phiên chơi' },
            { value: 'wallet', label: 'Giao dịch ví' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </PageHead>
      <Card>
        <CardBody>
          {tab === 'sessions' ? (
            sessions.length ? (
              sessions.map((s) => (
                <ListRow
                  key={s.id}
                  title={`${s.pcId} · ${s.startedAt}–${s.endedAt} · ${formatHm(s.durationSec)}`}
                  subtitle={s.refunded ? `Được hoàn ${formatXu(s.refunded)}` : undefined}
                  trailing={<b>−{formatXu(s.charged)}</b>}
                />
              ))
            ) : (
              <p className="py-8 text-center text-ink-dim">Chưa có phiên đã kết thúc.</p>
            )
          ) : (
            walletTx.map((tx) => <WalletTxRow key={tx.id} tx={tx} />)
          )}
        </CardBody>
      </Card>
    </ContentPanel>
  )
}

export function PlayerPassword() {
  const { language } = usePlayer()
  const { state, actions } = useCyber()
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const mismatch = again.length > 0 && again !== next
  return (
    <ContentPanel>
      <PageHead title={t(language, 'password')} />
      <Card className="max-w-[440px]">
        <CardHeader title={<span className="flex items-center gap-2"><KeyRound className="size-4" /> Mật khẩu đăng nhập máy</span>} />
        <CardBody className="pt-0">
          <Field label="Mật khẩu hiện tại">
            <TextInput aria-label="Mật khẩu hiện tại" type="password" value={cur} onChange={(e) => setCur(e.target.value)} />
          </Field>
          <Field label="Mật khẩu mới" hint="Ít nhất 6 ký tự.">
            <TextInput aria-label="Mật khẩu mới" type="password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Field label="Nhập lại mật khẩu mới">
            <TextInput aria-label="Nhập lại mật khẩu mới" type="password" value={again} onChange={(e) => setAgain(e.target.value)} />
          </Field>
          {mismatch ? (
            <div className="mb-3">
              <Notice tone="danger">Mật khẩu nhập lại không khớp.</Notice>
            </div>
          ) : null}
          <Button
            block
            variant="play"
            disabled={!cur || next.length < 6 || next !== again}
            onClick={() => {
              actions.changePassword()
              setCur('')
              setNext('')
              setAgain('')
            }}
          >
            Đổi mật khẩu
          </Button>
          {state.player.passwordChangedAt ? (
            <div className="mt-3">
              <Notice>Đã đổi mật khẩu lúc {state.player.passwordChangedAt}.</Notice>
            </div>
          ) : null}
        </CardBody>
      </Card>
    </ContentPanel>
  )
}

const LANGS: { value: Language; label: string; detail: string }[] = [
  { value: 'vi', label: 'Tiếng Việt', detail: 'Mặc định' },
  { value: 'en', label: 'English', detail: 'Menu & main titles' },
]

export function PlayerLanguage() {
  const { language } = usePlayer()
  const { actions } = useCyber()
  return (
    <ContentPanel>
      <PageHead title={t(language, 'language')} />
      <div className="grid max-w-[520px] grid-cols-2 gap-3">
        {LANGS.map((l) => (
          <button
            key={l.value}
            type="button"
            role="radio"
            aria-checked={language === l.value}
            onClick={() => actions.setLanguage(l.value)}
            className={cn('flex items-center gap-3 rounded-[18px] border p-4 text-left transition', language === l.value ? 'border-play bg-play/10' : 'border-edge-soft bg-surface hover:border-edge-strong')}
          >
            <div className="flex-1">
              <div className="font-extrabold">{l.label}</div>
              <div className="text-[12px] text-ink-dim">{l.detail}</div>
            </div>
            {language === l.value ? <Check className="size-5 text-play" /> : null}
          </button>
        ))}
      </div>
    </ContentPanel>
  )
}
