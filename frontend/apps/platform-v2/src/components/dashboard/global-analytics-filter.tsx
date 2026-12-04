import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import {
  type GrowthScope,
  type GrowthTimeframe,
  REGIONS,
  STORE_RECORDS,
} from './growth-mock-data'

export type CustomDateMode = 'single' | 'range'

export interface CustomDateSelection {
  mode: CustomDateMode
  singleDate: string // YYYY-MM-DD
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
}

export interface GlobalAnalyticsFilterState {
  scope: GrowthScope
  selectedRegion: string
  selectedStoreId: string
  timeframe: GrowthTimeframe
  customDate: CustomDateSelection
  comparePrev: boolean
}

/** YYYY-MM-DD of the UTC day `offset` days from today (chain day keys are UTC days). */
export function isoDay(offset = 0, now = new Date()): string {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset))
  return date.toISOString().slice(0, 10)
}

/** YYYY-MM-DD of the 1st of the month `offset` months from this one (UTC). */
function isoMonthStart(offset = 0, now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toISOString().slice(0, 10)
}

/** Longest range the picker accepts (one contract day-range read). */
export const MAX_CUSTOM_RANGE_DAYS = 366

export const DEFAULT_CUSTOM_DATE: CustomDateSelection = {
  mode: 'range',
  singleDate: isoDay(),
  startDate: isoDay(-29),
  endDate: isoDay(),
}

export const DEFAULT_GLOBAL_FILTER_STATE: GlobalAnalyticsFilterState = {
  scope: 'system',
  selectedRegion: 'Tất cả khu vực',
  selectedStoreId: 'all',
  timeframe: '30d',
  customDate: DEFAULT_CUSTOM_DATE,
  comparePrev: true,
}

const GLOBAL_FILTER_STORAGE_KEY = 'vvp_global_analytics_filter_v1'

/** Store ids for branches read from chain (see contracts/chain-branches.ts). */
export const CHAIN_STORE_ID_PREFIX = 'chain:'

export function isChainStoreId(id: string | undefined | null): boolean {
  return typeof id === 'string' && id.startsWith(CHAIN_STORE_ID_PREFIX)
}

/** Minimal store shape the filter needs; chain branches are mapped into this. */
export interface FilterStoreOption {
  id: string
  name: string
  region: string
  address?: string
}

export interface GlobalFilterContextValue {
  filterState: GlobalAnalyticsFilterState
  setFilterState: (
    next:
      | GlobalAnalyticsFilterState
      | ((prev: GlobalAnalyticsFilterState) => GlobalAnalyticsFilterState),
  ) => void
  allowedStoreIds?: string[]
  isShopOwnerMode?: boolean
  /** Branches loaded from chain. When non-empty they replace the mock store list. */
  chainStores?: FilterStoreOption[]
}

export const GlobalFilterContext = createContext<GlobalFilterContextValue | null>(null)

export function useGlobalFilter() {
  return useContext(GlobalFilterContext)
}

/**
 * Normalizes and validates filter state so scope, region, and store ID stay consistent
 * and only valid stores/regions are kept.
 */
export function normalizeGlobalFilterState(
  raw: Partial<GlobalAnalyticsFilterState> | GlobalAnalyticsFilterState,
): GlobalAnalyticsFilterState {
  const base: GlobalAnalyticsFilterState = {
    ...DEFAULT_GLOBAL_FILTER_STATE,
    ...raw,
    customDate: {
      ...DEFAULT_CUSTOM_DATE,
      ...(raw.customDate ?? {}),
    },
  }

  // Validate region
  if (!(REGIONS as readonly string[]).includes(base.selectedRegion)) {
    base.selectedRegion = 'Tất cả khu vực'
  }

  // Validate store
  if (isChainStoreId(base.selectedStoreId)) {
    // Chain branches are validated against the live directory by the dashboard.
    base.scope = 'store'
  } else if (base.selectedStoreId && base.selectedStoreId !== 'all') {
    const matchedStore = STORE_RECORDS.find((s) => s.id === base.selectedStoreId)
    if (matchedStore) {
      base.scope = 'store'
      base.selectedRegion = matchedStore.region
    } else {
      base.selectedStoreId = 'all'
      base.scope = base.selectedRegion !== 'Tất cả khu vực' ? 'region' : 'system'
    }
  } else {
    base.selectedStoreId = 'all'
    if (base.scope === 'store') {
      // If user explicitly picked scope === 'store' without a store yet, pick first store in region or system
      const candidate =
        STORE_RECORDS.find(
          (s) =>
            base.selectedRegion === 'Tất cả khu vực' || s.region === base.selectedRegion,
        ) ?? STORE_RECORDS[0]
      if (candidate) {
        base.selectedStoreId = candidate.id
        base.selectedRegion = candidate.region
      } else {
        base.scope = 'system'
      }
    } else if (base.selectedRegion !== 'Tất cả khu vực') {
      base.scope = 'region'
    } else {
      base.scope = 'system'
    }
  }

  // Validate timeframe
  if (
    base.timeframe !== 'today' &&
    base.timeframe !== '7d' &&
    base.timeframe !== '30d' &&
    base.timeframe !== 'all' &&
    base.timeframe !== 'custom'
  ) {
    base.timeframe = '30d'
  }

  return base
}

export function loadInitialGlobalFilterState(): GlobalAnalyticsFilterState {
  if (typeof window === 'undefined') {
    return DEFAULT_GLOBAL_FILTER_STATE
  }
  try {
    const saved = window.localStorage.getItem(GLOBAL_FILTER_STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<GlobalAnalyticsFilterState>
      return normalizeGlobalFilterState(parsed)
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_GLOBAL_FILTER_STATE
}

export function saveGlobalFilterState(state: GlobalAnalyticsFilterState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(GLOBAL_FILTER_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage write errors
  }
}

export function formatISOToVN(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

export function getCustomDateDaysCount(custom: CustomDateSelection): number {
  if (custom.mode === 'single') return 1
  const s = new Date(`${custom.startDate}T00:00:00`)
  const e = new Date(`${custom.endDate}T00:00:00`)
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 20
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1
  return Math.max(1, diff)
}

/** dd/mm/yyyy of a UTC day `offset` days from today (same day keys as the chain reads). */
function vnDay(offset = 0, now = new Date()) {
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset))
  const two = (value: number) => String(value).padStart(2, '0')
  return `${two(date.getUTCDate())}/${two(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`
}

export function getFilterTimeframeSummary(state: GlobalAnalyticsFilterState): {
  label: string
  rangeText: string
  shortRangeLabel: string
  compareLabel: string
  daysFactor: number
  daysCount: number
} {
  if (state.timeframe === 'today') {
    return {
      label: 'Hôm nay',
      rangeText: vnDay(),
      shortRangeLabel: vnDay(),
      compareLabel: `So với hôm qua (${vnDay(-1)})`,
      daysFactor: 1 / 28,
      daysCount: 1,
    }
  }
  if (state.timeframe === '7d') {
    return {
      label: '7 ngày gần nhất',
      rangeText: `${vnDay(-6)} - ${vnDay()}`,
      shortRangeLabel: `${vnDay(-6)} - ${vnDay()}`,
      compareLabel: 'So với 7 ngày trước',
      daysFactor: 0.28,
      daysCount: 7,
    }
  }
  if (state.timeframe === 'all') {
    return {
      label: 'Tất cả',
      rangeText: 'Từ lúc kinh doanh đến nay',
      shortRangeLabel: 'Từ lúc kinh doanh',
      compareLabel: 'Toàn bộ thời gian kinh doanh',
      daysFactor: 1.85,
      daysCount:
        Math.floor((Date.now() - Date.UTC(2020, 0, 1)) / 86_400_000) + 1,
    }
  }
  if (state.timeframe === 'custom') {
    const days = getCustomDateDaysCount(state.customDate)
    if (state.customDate.mode === 'single') {
      const vn = formatISOToVN(state.customDate.singleDate)
      return {
        label: `Ngày ${vn}`,
        rangeText: vn,
        shortRangeLabel: vn,
        compareLabel: `So với ngày liền trước (${formatISOToVN(
          new Date(Date.parse(`${state.customDate.singleDate}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10),
        )})`,
        daysFactor: 0.18,
        daysCount: 1,
      }
    }
    const startVN = formatISOToVN(state.customDate.startDate)
    const endVN = formatISOToVN(state.customDate.endDate)
    return {
      label: 'Tùy chỉnh',
      rangeText: `${startVN} - ${endVN}`,
      shortRangeLabel: `${startVN} - ${endVN}`,
      compareLabel: `So với ${days} ngày kỳ trước`,
      daysFactor: Math.min(1.6, Math.max(0.18, days / 30)),
      daysCount: days,
    }
  }
  return {
    label: '30 ngày gần nhất',
    rangeText: `${vnDay(-29)} - ${vnDay()}`,
    shortRangeLabel: `${vnDay(-29)} - ${vnDay()}`,
    compareLabel: 'So với 30 ngày trước',
    daysFactor: 1,
    daysCount: 30,
  }
}

/**
 * Top right Date Range Picker + Quick Preset Pill Bar (Hôm nay | 7 ngày | 30 ngày | Tất cả)
 * Shared across all modules.
 */
export const TopDateFilterBar: React.FC<{
  value?: GlobalAnalyticsFilterState
  onChange?: (next: GlobalAnalyticsFilterState) => void
  enableQuickReturnButton?: boolean
}> = ({ value: propValue, onChange: propOnChange }) => {
  const ctx = useGlobalFilter()
  const value = ctx ? ctx.filterState : (propValue ?? DEFAULT_GLOBAL_FILTER_STATE)

  const handleUpdate = useCallback(
    (next: GlobalAnalyticsFilterState) => {
      const normalized = normalizeGlobalFilterState(next)
      if (ctx) {
        ctx.setFilterState(normalized)
      }
      if (propOnChange) {
        propOnChange(normalized)
      }
    },
    [ctx, propOnChange],
  )

  const [popoverOpen, setPopoverOpen] = useState(false)
  const [draftMode, setDraftMode] = useState<CustomDateMode>(value.customDate.mode)
  const [draftSingle, setDraftSingle] = useState<string>(value.customDate.singleDate)
  const [draftStart, setDraftStart] = useState<string>(value.customDate.startDate)
  const [draftEnd, setDraftEnd] = useState<string>(value.customDate.endDate)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [popoverCoords, setPopoverCoords] = useState<{
    top: number
    left: number
    width: number
  }>({ top: 0, left: 0, width: 350 })

  const containerRef = useRef<HTMLDivElement>(null)
  const triggerBtnRef = useRef<HTMLButtonElement>(null)
  const portalPopoverRef = useRef<HTMLDivElement>(null)

  const summary = useMemo(() => getFilterTimeframeSummary(value), [value])

  const updatePopoverPosition = useCallback(() => {
    if (!triggerBtnRef.current || typeof window === 'undefined') return
    const rect = triggerBtnRef.current.getBoundingClientRect()
    const viewportW = window.innerWidth
    const desiredWidth = Math.min(360, viewportW - 24)
    let left = rect.left
    if (left + desiredWidth > viewportW - 12) {
      left = Math.max(12, viewportW - desiredWidth - 12)
    }
    setPopoverCoords({
      top: rect.bottom + 8,
      left,
      width: desiredWidth,
    })
  }, [])

  useEffect(() => {
    setDraftMode(value.customDate.mode)
    setDraftSingle(value.customDate.singleDate)
    setDraftStart(value.customDate.startDate)
    setDraftEnd(value.customDate.endDate)
  }, [value.customDate])

  useEffect(() => {
    if (!popoverOpen) return
    updatePopoverPosition()
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!portalPopoverRef.current || !portalPopoverRef.current.contains(target))
      ) {
        setPopoverOpen(false)
      }
    }
    const handleScrollOrResize = () => {
      updatePopoverPosition()
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('resize', handleScrollOrResize)
    window.addEventListener('scroll', handleScrollOrResize, true)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('resize', handleScrollOrResize)
      window.removeEventListener('scroll', handleScrollOrResize, true)
    }
  }, [popoverOpen, updatePopoverPosition])

  const handleApplyCustomDate = () => {
    const today = isoDay()
    if (draftMode === 'single' && (!draftSingle || draftSingle > today)) {
      setErrorMsg('Chọn một ngày từ hôm nay trở về trước.')
      return
    }
    if (draftMode === 'range') {
      if (!draftStart || !draftEnd) {
        setErrorMsg('Chọn đủ ngày bắt đầu và ngày kết thúc.')
        return
      }
      if (draftStart > draftEnd) {
        setErrorMsg('Ngày bắt đầu không được lớn hơn ngày kết thúc.')
        return
      }
      if (draftEnd > today) {
        setErrorMsg('Ngày kết thúc không được sau hôm nay.')
        return
      }
      const days = getCustomDateDaysCount({ mode: 'range', singleDate: '', startDate: draftStart, endDate: draftEnd })
      if (days > MAX_CUSTOM_RANGE_DAYS) {
        setErrorMsg(`Khoảng ngày tối đa ${MAX_CUSTOM_RANGE_DAYS} ngày.`)
        return
      }
    }
    setErrorMsg(null)
    handleUpdate({
      ...value,
      timeframe: 'custom',
      customDate: {
        mode: draftMode,
        singleDate: draftSingle,
        startDate: draftStart,
        endDate: draftEnd,
      },
    })
    setPopoverOpen(false)
  }

  const handleSelectQuickRange = (tf: GrowthTimeframe) => {
    setPopoverOpen(false)
    handleUpdate({
      ...value,
      timeframe: tf,
    })
  }

  return (
    <div
      ref={containerRef}
      className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 w-full lg:w-auto"
    >
      {/* Date Picker Button + Popover */}
      <div className="relative w-full sm:w-auto">
        <button
          ref={triggerBtnRef}
          type="button"
          onClick={() => {
            if (!popoverOpen) updatePopoverPosition()
            setPopoverOpen((prev) => !prev)
          }}
          className={`w-full sm:w-auto justify-between sm:justify-start ref-date-pill flex items-center gap-2.5 px-4 py-2.5 min-h-[42px] text-xs font-bold transition cursor-pointer ${
            value.timeframe === 'custom'
              ? 'text-[#06B6D4] ring-2 ring-[#22D3EE]/50 bg-white/90'
              : 'text-[#243746] hover:bg-white/90'
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <svg
              className="w-4 h-4 text-[#06B6D4] shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth="2"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <span className="truncate">{summary.shortRangeLabel}</span>
          </span>
          <svg
            className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
              popoverOpen ? 'rotate-180' : ''
            }`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth="2"
          >
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {popoverOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={portalPopoverRef}
              style={{
                position: 'fixed',
                top: `${popoverCoords.top}px`,
                left: `${popoverCoords.left}px`,
                width: `${popoverCoords.width}px`,
                zIndex: 9999,
              }}
              className="ref-glass-card p-4 border-2 border-white shadow-[0_24px_60px_rgba(15,35,65,0.24)] bg-white/95 backdrop-blur-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-extrabold text-[#1E2E3E]">
                  Chọn ngày / tháng / năm
                </span>
                <button
                  type="button"
                  onClick={() => setPopoverOpen(false)}
                  aria-label="Đóng lịch"
                  className="w-7 h-7 rounded-full bg-white/80 hover:bg-white text-[#64748B] hover:text-[#1E2E3E] flex items-center justify-center text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Mode Switch: 1 Ngày vs Khoảng ngày */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#E6F4FA]/90 border border-white mb-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setDraftMode('single')
                    setErrorMsg(null)
                  }}
                  className={`py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    draftMode === 'single'
                      ? 'bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#243746]'
                  }`}
                >
                  Chọn một ngày
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftMode('range')
                    setErrorMsg(null)
                  }}
                  className={`py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    draftMode === 'range'
                      ? 'bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#243746]'
                  }`}
                >
                  Từ ngày đến ngày
                </button>
              </div>

              {draftMode === 'single' ? (
                <div className="space-y-2 mb-3.5">
                  <label className="block text-[11px] font-semibold text-[#64748B]">
                    Ngày xem báo cáo (Ngày / Tháng / Năm)
                  </label>
                  <input
                    type="date"
                    value={draftSingle}
                    min="2020-01-01"
                    max={isoDay()}
                    onChange={(e) => setDraftSingle(e.target.value)}
                    className="w-full ref-date-pill px-3.5 py-2 text-xs font-bold text-[#1E2E3E] focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[
                      { label: `Hôm nay (${formatISOToVN(isoDay()).slice(0, 5)})`, iso: isoDay() },
                      { label: `Hôm qua (${formatISOToVN(isoDay(-1)).slice(0, 5)})`, iso: isoDay(-1) },
                      { label: `7 ngày trước (${formatISOToVN(isoDay(-7)).slice(0, 5)})`, iso: isoDay(-7) },
                      { label: `Đầu tháng (${formatISOToVN(isoMonthStart()).slice(0, 5)})`, iso: isoMonthStart() },
                    ].map((preset) => (
                      <button
                        key={preset.iso}
                        type="button"
                        onClick={() => setDraftSingle(preset.iso)}
                        className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border transition cursor-pointer ${
                          draftSingle === preset.iso
                            ? 'bg-[#E0F7FA] text-[#06B6D4] border-[#22D3EE]'
                            : 'bg-white/75 text-[#64748B] border-white hover:text-[#243746]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 mb-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10.5px] font-semibold text-[#64748B] mb-1">
                        Từ ngày
                      </label>
                      <input
                        type="date"
                        value={draftStart}
                        min="2020-01-01"
                        max={isoDay()}
                        onChange={(e) => {
                          setDraftStart(e.target.value)
                          setErrorMsg(null)
                        }}
                        className="w-full ref-date-pill px-2.5 py-2 text-[11.5px] font-bold text-[#1E2E3E] focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-[#64748B] mb-1">
                        Đến ngày
                      </label>
                      <input
                        type="date"
                        value={draftEnd}
                        min="2020-01-01"
                        max={isoDay()}
                        onChange={(e) => {
                          setDraftEnd(e.target.value)
                          setErrorMsg(null)
                        }}
                        className="w-full ref-date-pill px-2.5 py-2 text-[11.5px] font-bold text-[#1E2E3E] focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {[
                      { label: 'Tháng này', s: isoMonthStart(), e: isoDay() },
                      {
                        label: `Tháng ${formatISOToVN(isoMonthStart(-1)).slice(3)}`,
                        s: isoMonthStart(-1),
                        e: new Date(Date.parse(`${isoMonthStart()}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10),
                      },
                      { label: '90 ngày gần nhất', s: isoDay(-89), e: isoDay() },
                      { label: 'Năm nay', s: `${isoDay().slice(0, 4)}-01-01`, e: isoDay() },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setDraftStart(preset.s)
                          setDraftEnd(preset.e)
                          setErrorMsg(null)
                        }}
                        className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border transition cursor-pointer ${
                          draftStart === preset.s && draftEnd === preset.e
                            ? 'bg-[#E0F7FA] text-[#06B6D4] border-[#22D3EE]'
                            : 'bg-white/75 text-[#64748B] border-white hover:text-[#243746]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {errorMsg && (
                <p className="text-[11px] font-semibold text-rose-500 mb-2.5">{errorMsg}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/60">
                <button
                  type="button"
                  onClick={() => setPopoverOpen(false)}
                  className="px-3.5 py-2 rounded-full text-xs font-semibold text-[#64748B] hover:text-[#243746] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleApplyCustomDate}
                  className="px-4 py-2 rounded-full text-xs font-bold text-white bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] shadow-[0_4px_12px_rgba(6,182,212,0.3)] cursor-pointer"
                >
                  Áp dụng lịch
                </button>
              </div>
            </div>,
            document.body,
          )}
      </div>

      {/* Quick Timeframe Pills: Hôm nay | 7 ngày | 30 ngày | Tất cả */}
      <div className="ref-date-pill p-1 grid grid-cols-4 sm:flex sm:items-center gap-1 w-full sm:w-auto">
        {(
          [
            { key: 'today', label: 'Hôm nay' },
            { key: '7d', label: '7 ngày gần nhất' },
            { key: '30d', label: '30 ngày gần nhất' },
            { key: 'all', label: 'Tất cả' },
          ] as { key: GrowthTimeframe; label: string }[]
        ).map((tf) => {
          const active = value.timeframe === tf.key
          return (
            <button
              key={tf.key}
              type="button"
              onClick={() => handleSelectQuickRange(tf.key)}
              className={`px-2 sm:px-3.5 py-1.5 min-h-[34px] rounded-full text-xs font-bold transition-all cursor-pointer text-center whitespace-nowrap ${
                active ? 'ref-time-pill-active' : 'text-[#64748B] hover:text-[#243746]'
              }`}
            >
              {tf.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Approved Global Filter Bar (Phạm vi | Khu vực | Chọn tiệm | So sánh với kỳ trước)
 * Restored to the exact approved layout and styling on desktop and mobile.
 * Synchronized across ALL pages via GlobalFilterContext and parent props.
 */
export const GlobalAnalyticsFilter: React.FC<{
  value?: GlobalAnalyticsFilterState
  onChange?: (next: GlobalAnalyticsFilterState) => void
}> = ({ value: propValue, onChange: propOnChange }) => {
  const ctx = useGlobalFilter()
  const value = ctx ? ctx.filterState : (propValue ?? DEFAULT_GLOBAL_FILTER_STATE)

  const handleUpdate = useCallback(
    (next: GlobalAnalyticsFilterState) => {
      const normalized = normalizeGlobalFilterState(next)
      if (ctx) {
        ctx.setFilterState(normalized)
      }
      if (propOnChange) {
        propOnChange(normalized)
      }
    },
    [ctx, propOnChange],
  )

  const [storeFilterQuery, setStoreFilterQuery] = useState('')
  const [storeDropdownOpen, setStoreDropdownOpen] = useState(false)
  const [mobileFilterExpanded, setMobileFilterExpanded] = useState(false)
  const [showFloatingReturn, setShowFloatingReturn] = useState(false)
  const [storeDropdownCoords, setStoreDropdownCoords] = useState<{
    top: number
    left: number
    width: number
  }>({ top: 0, left: 0, width: 280 })

  const storeDropdownRef = useRef<HTMLDivElement>(null)
  const storeInputWrapRef = useRef<HTMLDivElement>(null)
  const storePortalRef = useRef<HTMLDivElement>(null)
  const filterAnchorRef = useRef<HTMLDivElement>(null)

  const updateStoreDropdownCoords = useCallback(() => {
    if (!storeInputWrapRef.current || typeof window === 'undefined') return
    const rect = storeInputWrapRef.current.getBoundingClientRect()
    const viewportW = window.innerWidth
    const width = Math.min(Math.max(rect.width, 260), viewportW - 24)
    let left = rect.left
    if (left + width > viewportW - 12) {
      left = Math.max(12, viewportW - width - 12)
    }
    setStoreDropdownCoords({
      top: rect.bottom + 6,
      left,
      width,
    })
  }, [])

  useEffect(() => {
    if (!storeDropdownOpen) return
    updateStoreDropdownCoords()
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        storeDropdownRef.current &&
        !storeDropdownRef.current.contains(target) &&
        (!storePortalRef.current || !storePortalRef.current.contains(target))
      ) {
        setStoreDropdownOpen(false)
      }
    }
    const handleScrollOrResize = () => {
      updateStoreDropdownCoords()
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('resize', handleScrollOrResize)
    window.addEventListener('scroll', handleScrollOrResize, true)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('resize', handleScrollOrResize)
      window.removeEventListener('scroll', handleScrollOrResize, true)
    }
  }, [storeDropdownOpen, updateStoreDropdownCoords])

  // Track scroll position on mobile to show quick-return floating button
  useEffect(() => {
    const handleScroll = () => {
      if (!filterAnchorRef.current) return
      const rect = filterAnchorRef.current.getBoundingClientRect()
      setShowFloatingReturn(rect.bottom < -120)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const isShopOwnerMode = Boolean(ctx?.isShopOwnerMode)
  const allowedStoreIds = ctx?.allowedStoreIds

  const chainStores = ctx?.chainStores
  const storeSource: FilterStoreOption[] = useMemo(
    () => (chainStores && chainStores.length > 0 ? chainStores : STORE_RECORDS),
    [chainStores],
  )
  const usingChainStores = storeSource !== STORE_RECORDS

  const availableStores = useMemo(() => {
    return storeSource.filter((s) => {
      if (isShopOwnerMode && allowedStoreIds && !allowedStoreIds.includes(s.id)) {
        return false
      }
      if (
        value.selectedRegion !== 'Tất cả khu vực' &&
        s.region !== value.selectedRegion
      ) {
        return false
      }
      if (storeFilterQuery.trim() !== '') {
        const query = storeFilterQuery.toLowerCase()
        return (
          s.name.toLowerCase().includes(query) ||
          (s.address ?? '').toLowerCase().includes(query)
        )
      }
      return true
    })
  }, [storeSource, value.selectedRegion, storeFilterQuery, isShopOwnerMode, allowedStoreIds])

  const activeStore = useMemo(
    () => storeSource.find((s) => s.id === value.selectedStoreId),
    [storeSource, value.selectedStoreId],
  )

  const activeFilterSummaryLabel = useMemo(() => {
    if (activeStore) return activeStore.name
    if (isShopOwnerMode && allowedStoreIds) {
      return `Tất cả tiệm của tôi (${allowedStoreIds.length} tiệm)`
    }
    if (value.selectedRegion !== 'Tất cả khu vực') return value.selectedRegion
    return 'Toàn hệ thống'
  }, [activeStore, value.selectedRegion, isShopOwnerMode, allowedStoreIds])

  const handleScrollBackToFilter = () => {
    filterAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setMobileFilterExpanded(true)
  }

  return (
    <>
      <div ref={filterAnchorRef} className="ref-glass-card p-3.5 sm:p-4 relative z-30">
        {/* Mobile Collapsible Filter Toggle Row (Only visible on < sm screens) */}
        <div className="flex sm:hidden items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth="2.2"
              >
                <path
                  d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-[#64748B] block leading-tight">
                Bộ lọc phạm vi & tiệm
              </span>
              <span className="text-xs font-extrabold text-[#243746] truncate block">
                {activeFilterSummaryLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileFilterExpanded((prev) => !prev)}
            aria-expanded={mobileFilterExpanded}
            className="px-3 py-1.5 min-h-[34px] rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1.5 bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white shadow-[0_3px_10px_rgba(6,182,212,0.3)] shrink-0"
          >
            <span>{mobileFilterExpanded ? 'Thu gọn ▲' : 'Bộ lọc ▼'}</span>
          </button>
        </div>

        {/* 4 Approved Filter Controls: Always visible on >= sm, collapsible on mobile */}
        <div
          className={`${
            mobileFilterExpanded ? 'grid mt-3 pt-3 border-t border-slate-200/60' : 'hidden sm:grid'
          } grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-center`}
        >
          {/* Filter 1 — Phạm vi */}
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
              Phạm vi
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#06B6D4]">
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth="2"
                >
                  <path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4" />
                </svg>
              </span>
              <select
                value={value.scope}
                onChange={(e) => {
                  const s = e.target.value as GrowthScope
                  if (s === 'system') {
                    handleUpdate({
                      ...value,
                      scope: 'system',
                      selectedRegion: 'Tất cả khu vực',
                      selectedStoreId: 'all',
                    })
                  } else if (s === 'region') {
                    handleUpdate({
                      ...value,
                      scope: 'region',
                      selectedRegion:
                        value.selectedRegion === 'Tất cả khu vực'
                          ? 'TP. Hồ Chí Minh'
                          : value.selectedRegion,
                      selectedStoreId: 'all',
                    })
                  } else {
                    const firstStoreInRegion =
                      storeSource.find(
                        (st) =>
                          value.selectedRegion === 'Tất cả khu vực' ||
                          st.region === value.selectedRegion,
                      ) ?? storeSource[0]
                    handleUpdate({
                      ...value,
                      scope: 'store',
                      selectedStoreId:
                        value.selectedStoreId === 'all'
                          ? (firstStoreInRegion?.id ?? 'store-1')
                          : value.selectedStoreId,
                      selectedRegion:
                        value.selectedStoreId === 'all'
                          ? (firstStoreInRegion?.region ?? value.selectedRegion)
                          : value.selectedRegion,
                    })
                  }
                }}
                className="w-full ref-filter-select pl-9 pr-8 py-2.5 min-h-[42px] text-xs font-bold text-[#243746] appearance-none cursor-pointer focus:outline-none"
              >
                <option value="system">Toàn hệ thống</option>
                <option value="region">Theo khu vực</option>
                <option value="store">Một tiệm</option>
              </select>
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]">
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth="2"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </span>
            </div>
          </div>

          {/* Filter 2 — Khu vực */}
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
              Khu vực
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#06B6D4]">
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth="2"
                >
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
              </span>
              <select
                value={value.selectedRegion}
                onChange={(e) => {
                  const reg = e.target.value
                  handleUpdate({
                    ...value,
                    selectedRegion: reg,
                    scope: reg === 'Tất cả khu vực' ? 'system' : 'region',
                    selectedStoreId: 'all',
                  })
                }}
                className="w-full ref-filter-select pl-9 pr-8 py-2.5 min-h-[42px] text-xs font-bold text-[#243746] appearance-none cursor-pointer focus:outline-none"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]">
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth="2"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </span>
            </div>
          </div>

          {/* Filter 3 — Chọn tiệm (Searchable Dropdown) */}
          <div className="lg:col-span-4 relative" ref={storeDropdownRef}>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
              Chọn tiệm
            </label>
            <div className="relative" ref={storeInputWrapRef}>
              <input
                type="text"
                value={
                  storeDropdownOpen
                    ? storeFilterQuery
                    : value.selectedStoreId === 'all'
                      ? ''
                      : (activeStore?.name ?? '')
                }
                placeholder={
                  value.selectedStoreId === 'all'
                    ? 'Tất cả tiệm (Tìm theo tên...)'
                    : activeStore?.name
                }
                onFocus={() => {
                  setStoreFilterQuery('')
                  updateStoreDropdownCoords()
                  setStoreDropdownOpen(true)
                }}
                onChange={(e) => {
                  setStoreFilterQuery(e.target.value)
                  updateStoreDropdownCoords()
                  setStoreDropdownOpen(true)
                }}
                className="w-full ref-filter-select pl-9 pr-8 py-2.5 min-h-[42px] text-xs font-bold text-[#243746] placeholder-[#64748B] focus:outline-none"
              />
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#06B6D4]">
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth="2"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="M21 21l-4.35-4.35" strokeLinecap="round" />
                </svg>
              </span>
              {(value.selectedStoreId !== 'all' || storeDropdownOpen) && (
                <button
                  type="button"
                  onClick={() => {
                    setStoreFilterQuery('')
                    setStoreDropdownOpen(false)
                    handleUpdate({
                      ...value,
                      selectedStoreId: 'all',
                      scope:
                        value.selectedRegion === 'Tất cả khu vực' ? 'system' : 'region',
                    })
                  }}
                  aria-label="Xóa chọn tiệm"
                  className="w-6 h-6 rounded-full text-[#64748B] hover:text-[#243746] absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer"
                >
                  ✕
                </button>
              )}

              {storeDropdownOpen &&
                typeof document !== 'undefined' &&
                createPortal(
                  <div
                    ref={storePortalRef}
                    style={{
                      position: 'fixed',
                      top: `${storeDropdownCoords.top}px`,
                      left: `${storeDropdownCoords.left}px`,
                      width: `${storeDropdownCoords.width}px`,
                      zIndex: 9999,
                    }}
                    className="ref-glass-card p-1.5 max-h-60 overflow-y-auto border border-white shadow-[0_18px_45px_rgba(15,35,65,0.22)] bg-white/95 backdrop-blur-xl"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setStoreDropdownOpen(false)
                        handleUpdate({
                          ...value,
                          selectedStoreId: 'all',
                          scope:
                            value.selectedRegion === 'Tất cả khu vực' ? 'system' : 'region',
                        })
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        value.selectedStoreId === 'all'
                          ? 'bg-[#E0F7FA] text-[#06B6D4]'
                          : 'text-[#243746] hover:bg-white/70'
                      }`}
                    >
                      {isShopOwnerMode && allowedStoreIds
                        ? `Tất cả tiệm của tôi (${allowedStoreIds.length} tiệm)`
                        : `Tất cả tiệm (${usingChainStores ? storeSource.length : 286} tiệm)`}
                    </button>
                    {availableStores.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setStoreDropdownOpen(false)
                          handleUpdate({
                            ...value,
                            selectedStoreId: s.id,
                            selectedRegion: s.region,
                            scope: 'store',
                          })
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs transition cursor-pointer flex items-center justify-between ${
                          value.selectedStoreId === s.id
                            ? 'bg-[#E0F7FA] text-[#06B6D4] font-bold'
                            : 'text-[#243746] hover:bg-white/70'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate">{s.name}</span>
                          {s.address && (
                            <span className="block truncate text-[10.5px] text-[#64748B] font-normal">
                              {s.address}
                            </span>
                          )}
                        </span>
                        <span className="text-[10.5px] text-[#64748B] ml-2 shrink-0">
                          {s.region}
                        </span>
                      </button>
                    ))}
                  </div>,
                  document.body,
                )}
            </div>
          </div>

          {/* Filter 4 — So sánh với kỳ trước Toggle */}
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1 whitespace-nowrap">
              So sánh với kỳ trước
            </label>
            <div
              onClick={() =>
                handleUpdate({
                  ...value,
                  comparePrev: !value.comparePrev,
                })
              }
              className="w-full ref-filter-select px-3 py-1.5 min-h-[42px] flex items-center justify-between gap-2 cursor-pointer select-none"
            >
              <span
                className={`text-xs font-bold ${
                  value.comparePrev ? 'text-[#06B6D4]' : 'text-[#64748B]'
                }`}
              >
                {value.comparePrev ? 'Đang bật' : 'Đang tắt'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={value.comparePrev}
                onClick={(e) => {
                  e.stopPropagation()
                  handleUpdate({
                    ...value,
                    comparePrev: !value.comparePrev,
                  })
                }}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer flex items-center shrink-0 ${
                  value.comparePrev
                    ? 'bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] shadow-[0_3px_10px_rgba(6,182,212,0.35)]'
                    : 'bg-slate-300/80'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                    value.comparePrev ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Quick Return to Filter Floating Button */}
      {showFloatingReturn && (
        <button
          type="button"
          onClick={handleScrollBackToFilter}
          aria-label="Quay lại bộ lọc"
          title="Quay lại bộ lọc"
          className="sm:hidden fixed bottom-5 right-4 z-40 w-12 h-12 rounded-full ref-glass-card border-2 border-white shadow-[0_8px_24px_rgba(6,182,212,0.38)] bg-gradient-to-br from-[#22D3EE] to-[#06B6D4] text-white flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth="2.2"
          >
            <path
              d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
    </>
  )
}
