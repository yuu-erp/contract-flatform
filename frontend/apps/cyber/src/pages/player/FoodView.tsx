import { ClipboardList } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatNumber } from '../../data/format'
import { usePlayer } from '../../data/hooks'
import { useCyber } from '../../data/store'
import { cartItems, OrderStatusPill } from '../shared/Flows'
import type { FoodItem } from '../../data/types'
import { FoodCard } from '../../domain'
import { Button, Card, CardBody, CardHeader, ListRow, Notice, SearchInput, Tabs } from '../../ui'
import { ContentPanel, PageHead } from '../../layout/DashboardLayout'

type Cat = 'all' | 'Mì' | 'Nước' | 'Cơm'

export function FoodView() {
  const { foods, player, session, branchId } = usePlayer()
  const { state, actions } = useCyber()
  const [msg, setMsg] = useState<{ tone: 'play' | 'danger'; text: string } | null>(null)
  const mine = state.orders.filter((o) => o.memberId === player.id).slice(0, 5)
  const [cat, setCat] = useState<Cat>('all')
  const [q, setQ] = useState('')
  const [cart, setCart] = useState<Record<string, number>>({})
  const shown = useMemo(
    () => foods.filter((f) => (cat === 'all' || f.category === cat) && f.name.toLowerCase().includes(q.trim().toLowerCase())),
    [foods, cat, q],
  )
  const add = (f: FoodItem) => setCart((c) => ({ ...c, [f.id]: (c[f.id] ?? 0) + 1 }))
  const count = Object.values(cart).reduce((a, b) => a + b, 0)
  const total = foods.reduce((sum, f) => sum + (cart[f.id] ?? 0) * f.price, 0)

  return (
    <ContentPanel>
      <PageHead title="Gọi món">
        <SearchInput value={q} onChange={setQ} placeholder="Tìm kiếm món ăn…" className="w-[240px]" />
      </PageHead>
      <div className="mt-4 flex items-center justify-between">
        <Tabs
          items={[
            { value: 'all', label: 'Tất cả' },
            { value: 'Mì', label: 'Mì' },
            { value: 'Nước', label: 'Nước' },
            { value: 'Cơm', label: 'Cơm' },
          ]}
          value={cat}
          onChange={setCat}
        />
        <div className="flex items-center gap-2.5 rounded-[14px] border border-edge bg-black/25 px-3.5 py-1.5">
          <ClipboardList className="size-5" />
          <div className="leading-tight">
            <div className="caption">Giỏ món</div>
            <div className="text-sm font-extrabold">
              {count} món · {formatNumber(total)} xu
            </div>
          </div>
          <Button
            size="sm"
            variant="play"
            disabled={count === 0 || !session}
            onClick={() => {
              if (total > player.mainBalance) {
                setMsg({ tone: 'danger', text: 'Ví chính không đủ. Nạp thêm rồi đặt lại.' })
                return
              }
              actions.placeOrder(branchId, session!.pcId, player.id, cartItems(cart), 'player')
              setMsg({ tone: 'play', text: `Đã đặt ${count} món · trừ ${formatNumber(total)} xu. Quầy đang chuẩn bị.` })
              setCart({})
            }}
          >
            Đặt món
          </Button>
        </div>
      </div>
      {msg ? (
        <div className="mt-3">
          <Notice tone={msg.tone}>{msg.text}</Notice>
        </div>
      ) : null}
      <div className="mt-4 grid grid-cols-4 gap-3.5">
        {shown.map((f) => (
          <FoodCard key={f.id} item={f} onAdd={add} />
        ))}
      </div>
      {mine.length ? (
        <Card className="mt-4">
          <CardHeader title="Đơn của tôi" />
          <CardBody className="pt-0">
            {mine.map((o) => (
              <ListRow
                key={o.id}
                title={o.items.map((it) => `${it.name} ×${it.qty}`).join(' · ')}
                subtitle={`${o.at} · ${o.pcId} · ${formatNumber(o.total)} xu`}
                trailing={<OrderStatusPill status={o.status} />}
              />
            ))}
          </CardBody>
        </Card>
      ) : null}
    </ContentPanel>
  )
}
