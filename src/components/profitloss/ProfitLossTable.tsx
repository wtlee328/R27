import React, { useRef, useState, useEffect, useCallback } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ProfitLossData, ProfitLossRow } from '../../types'

interface ProfitLossTableProps {
  data: ProfitLossData
  selectedMonth?: number | 'all'
}

const QUARTER_JUMPS = [
  { label: 'Q1 (1-3月)', monthIndex: 0 },
  { label: 'Q2 (4-6月)', monthIndex: 3 },
  { label: 'Q3 (7-9月)', monthIndex: 6 },
  { label: 'Q4 (10-12月)', monthIndex: 9 },
] as const

export function ProfitLossTable({ data, selectedMonth = 'all' }: ProfitLossTableProps) {
  const months = Array.from({ length: 12 }, (_, i) => `${i + 1}月`)

  const tableContainerRef = useRef<HTMLDivElement | null>(null)
  const topScrollbarRef = useRef<HTMLDivElement | null>(null)
  const tableRef = useRef<HTMLTableElement | null>(null)
  const monthHeaderRefs = useRef<(HTMLTableCellElement | null)[]>([])
  const totalHeaderRef = useRef<HTMLTableCellElement | null>(null)
  const isSyncingScrollRef = useRef<'top' | 'table' | null>(null)

  // Drag-to-scroll state
  const dragStateRef = useRef<{ isDown: boolean; startX: number; scrollLeft: number }>({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
  })
  const [isDragging, setIsDragging] = useState(false)

  // Scrollbar geometry & edge indicators
  const [tableScrollWidth, setTableScrollWidth] = useState(1100)
  const [hasOverflow, setHasOverflow] = useState(false)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  // Determine base amounts for income and expense separately
  const targetMonthIndex = typeof selectedMonth === 'number' ? selectedMonth - 1 : null

  const incomeBase =
    targetMonthIndex !== null
      ? data.totalIncome[targetMonthIndex] || 0
      : data.totalIncome.reduce((a, b) => (a || 0) + (b || 0), 0)

  const expenseBase =
    targetMonthIndex !== null
      ? data.totalExpenses[targetMonthIndex] || 0
      : data.totalExpenses.reduce((a, b) => (a || 0) + (b || 0), 0)

  const updateScrollMetrics = useCallback(() => {
    const container = tableContainerRef.current
    const table = tableRef.current
    if (!container || !table) return

    const sw = table.scrollWidth
    const cw = container.clientWidth
    const sl = container.scrollLeft

    setTableScrollWidth(sw)
    setHasOverflow(sw - cw > 2)
    setCanScrollLeft(sl > 2)
    setCanScrollRight(sl + cw < sw - 2)
  }, [])

  useEffect(() => {
    updateScrollMetrics()
    const container = tableContainerRef.current
    const table = tableRef.current
    if (!container || !table) return

    const resizeObserver = new ResizeObserver(() => {
      updateScrollMetrics()
    })
    resizeObserver.observe(container)
    resizeObserver.observe(table)
    return () => resizeObserver.disconnect()
  }, [updateScrollMetrics, data, selectedMonth])

  // Auto-scroll selected month into view when filter changes
  useEffect(() => {
    if (targetMonthIndex === null) return
    const container = tableContainerRef.current
    const th = monthHeaderRefs.current[targetMonthIndex]
    if (!container || !th) return

    const stickyColWidth = 192 // w-48
    const targetLeft = Math.max(
      0,
      th.offsetLeft - stickyColWidth - (container.clientWidth - stickyColWidth - th.offsetWidth) / 2
    )
    container.scrollTo({ left: targetLeft, behavior: 'smooth' })
  }, [targetMonthIndex])

  const handleTopScroll = () => {
    if (isSyncingScrollRef.current === 'table') {
      isSyncingScrollRef.current = null
      return
    }
    const topEl = topScrollbarRef.current
    const tableEl = tableContainerRef.current
    if (!topEl || !tableEl) return
    isSyncingScrollRef.current = 'top'
    tableEl.scrollLeft = topEl.scrollLeft
    updateScrollMetrics()
  }

  const handleTableScroll = () => {
    if (isSyncingScrollRef.current === 'top') {
      isSyncingScrollRef.current = null
      return
    }
    const topEl = topScrollbarRef.current
    const tableEl = tableContainerRef.current
    if (topEl && tableEl) {
      isSyncingScrollRef.current = 'table'
      topEl.scrollLeft = tableEl.scrollLeft
    }
    updateScrollMetrics()
  }

  const scrollByAmount = (delta: number) => {
    const container = tableContainerRef.current
    if (!container) return
    container.scrollBy({ left: delta, behavior: 'smooth' })
  }

  const scrollToMonth = (monthIndex: number) => {
    const container = tableContainerRef.current
    const th = monthHeaderRefs.current[monthIndex]
    if (!container || !th) return
    const stickyColWidth = 192 // w-48
    const targetLeft = Math.max(0, th.offsetLeft - stickyColWidth)
    container.scrollTo({ left: targetLeft, behavior: 'smooth' })
  }

  const scrollToTotal = () => {
    const container = tableContainerRef.current
    if (!container) return
    container.scrollTo({ left: container.scrollWidth, behavior: 'smooth' })
  }

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const container = tableContainerRef.current
    if (!container || !hasOverflow) return
    dragStateRef.current = {
      isDown: true,
      startX: e.pageX - container.offsetLeft,
      scrollLeft: container.scrollLeft,
    }
    setIsDragging(true)
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.isDown) return
    const container = tableContainerRef.current
    if (!container) return
    e.preventDefault()
    const x = e.pageX - container.offsetLeft
    const walk = (x - dragStateRef.current.startX) * 1.2
    container.scrollLeft = dragStateRef.current.scrollLeft - walk
  }

  const stopDragging = () => {
    if (dragStateRef.current.isDown) {
      dragStateRef.current.isDown = false
      setIsDragging(false)
    }
  }

  const formatCurrency = (val: number | null) => {
    if (val === null || val === 0) return '-'
    return val.toLocaleString()
  }

  const formatPercentage = (val: number | null, base: number) => {
    if (val === null || val === 0 || !base || base <= 0) return '-'
    const pct = (val / base) * 100
    return `${pct.toFixed(2)}%`
  }

  const stickyShadowClass = canScrollLeft
    ? 'shadow-[4px_0_8px_-4px_rgba(28,25,23,0.14)]'
    : ''

  const renderRow = (row: ProfitLossRow, type: 'income' | 'expense', isBold = false) => {
    const base = type === 'income' ? incomeBase : expenseBase

    return (
      <tr key={row.category} className="group hover:bg-stone-50/80 border-b border-stone-100 last:border-0 transition-colors duration-150">
        <td
          className={`sticky left-0 z-10 bg-white group-hover:bg-stone-50 px-5 py-2.5 w-48 min-w-[192px] border-r border-stone-100 transition-colors ${stickyShadowClass} ${
            isBold ? 'font-bold text-stone-900' : 'text-stone-700'
          }`}
        >
          {row.category}
        </td>
        {row.months.map((m, i) => {
          const isHighlighted = targetMonthIndex === i
          return (
            <React.Fragment key={i}>
              <td
                className={`px-4 py-2.5 text-right tabular-nums whitespace-nowrap transition-colors ${
                  isHighlighted
                    ? 'bg-amber-50/80 font-bold text-stone-950 border-l border-amber-200'
                    : 'text-stone-500'
                }`}
              >
                {formatCurrency(m)}
              </td>
              {/* Insert percentage column right next to selected month */}
              {isHighlighted && (
                <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-900 bg-amber-100/70 border-r border-amber-300 tabular-nums whitespace-nowrap">
                  {formatPercentage(m, base)}
                </td>
              )}
            </React.Fragment>
          )
        })}

        {/* If viewing all months, display full-year percentage right before total */}
        {targetMonthIndex === null && (
          <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-900 bg-amber-50/90 border-x border-amber-300 tabular-nums whitespace-nowrap">
            {formatPercentage(row.total, base)}
          </td>
        )}

        <td className={`px-5 py-2.5 text-right tabular-nums whitespace-nowrap ${isBold ? 'font-bold text-stone-900' : 'font-medium text-stone-700'}`}>
          {formatCurrency(row.total)}
        </td>
      </tr>
    )
  }

  const renderTotalRow = (label: string, totals: (number | null)[], type: 'income' | 'expense' | 'net') => {
    const yearTotal = totals.reduce((a, b) => (a || 0) + (b || 0), 0)
    const isNet = type === 'net'
    const base = type === 'income' ? incomeBase : type === 'expense' ? expenseBase : 0

    return (
      <tr className={`${isNet ? 'bg-stone-900 text-white' : 'bg-stone-100'} border-y border-stone-200`}>
        <td
          className={`sticky left-0 z-10 px-5 py-3 font-bold w-48 min-w-[192px] border-r ${
            isNet ? 'bg-stone-900 border-stone-800' : 'bg-stone-100 border-stone-200'
          } ${stickyShadowClass}`}
        >
          {label}
        </td>
        {totals.map((m, i) => {
          const isHighlighted = targetMonthIndex === i
          return (
            <React.Fragment key={i}>
              <td
                className={`px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap ${
                  isHighlighted
                    ? isNet
                      ? 'bg-stone-800 text-amber-300 border-l border-stone-700'
                      : 'bg-amber-100/70 text-stone-950 border-l border-amber-300'
                    : isNet && m !== null
                    ? m >= 0
                      ? 'text-emerald-400'
                      : 'text-red-400'
                    : ''
                }`}
              >
                {formatCurrency(m)}
              </td>
              {/* Percentage for totals (Net profit shows '-') */}
              {isHighlighted && (
                <td
                  className={`px-4 py-3 text-right font-mono font-black border-r tabular-nums whitespace-nowrap ${
                    isNet
                      ? 'bg-stone-800 text-stone-400 border-stone-700'
                      : 'bg-amber-200/80 text-stone-950 border-amber-300'
                  }`}
                >
                  {isNet ? '-' : formatPercentage(m, base)}
                </td>
              )}
            </React.Fragment>
          )
        })}

        {/* Full year percentage column if all months selected */}
        {targetMonthIndex === null && (
          <td
            className={`px-4 py-3 text-right font-mono font-black border-x tabular-nums whitespace-nowrap ${
              isNet
                ? 'bg-stone-800 text-stone-400 border-stone-700'
                : 'bg-amber-100/90 text-stone-950 border-amber-300'
            }`}
          >
            {isNet ? '-' : formatPercentage(yearTotal, base)}
          </td>
        )}

        <td
          className={`px-5 py-3 text-right font-bold tabular-nums whitespace-nowrap ${
            isNet ? (yearTotal >= 0 ? 'text-emerald-400' : 'text-red-400') : ''
          }`}
        >
          {formatCurrency(yearTotal)}
        </td>
      </tr>
    )
  }

  const colSpanCount = 15

  return (
    <div className="border border-stone-200 rounded-2xl bg-white shadow-sm">
      {/* Sticky Top Month Navigation Bar & Synchronized Top Horizontal Scrollbar */}
      {hasOverflow && (
        <div className="sticky top-0 z-20 bg-stone-50/95 backdrop-blur-sm border-b border-stone-200 rounded-t-2xl">
          <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-stone-400 mr-1 hidden sm:inline">快速定位：</span>
              {QUARTER_JUMPS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => scrollToMonth(q.monthIndex)}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-stone-200 text-stone-700 hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-colors cursor-pointer"
                >
                  {q.label}
                </button>
              ))}
              <button
                type="button"
                onClick={scrollToTotal}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-500 hover:text-white hover:border-amber-500 transition-colors cursor-pointer"
              >
                總計
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-stone-400 hidden md:inline">
                可拖曳表格或使用捲軸左右檢視
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollByAmount(-360)}
                  disabled={!canScrollLeft}
                  aria-label="向左捲動月份"
                  className="p-1.5 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollByAmount(360)}
                  disabled={!canScrollRight}
                  aria-label="向右捲動月份"
                  className="p-1.5 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Synchronized Top Scrollbar */}
          <div
            ref={topScrollbarRef}
            onScroll={handleTopScroll}
            className="overflow-x-auto border-t border-stone-200/70"
            style={{ height: '14px' }}
          >
            <div style={{ width: `${tableScrollWidth}px`, height: '1px' }} />
          </div>
        </div>
      )}

      {/* Main Scrollable Table Container */}
      <div
        ref={tableContainerRef}
        onScroll={handleTableScroll}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopDragging}
        onMouseLeave={stopDragging}
        className={`overflow-x-auto ${hasOverflow ? 'rounded-b-2xl' : 'rounded-2xl'} ${
          hasOverflow ? (isDragging ? 'cursor-grabbing select-none' : 'cursor-grab') : ''
        }`}
      >
        <table ref={tableRef} className="w-full text-sm text-left min-w-[1100px] border-separate border-spacing-0">
          <thead className="bg-stone-50/80 text-stone-500 border-b border-stone-200">
            <tr>
              <th
                className={`sticky left-0 z-10 bg-stone-50 px-5 py-3.5 font-semibold text-xs uppercase tracking-wider w-48 min-w-[192px] border-b border-r border-stone-200 ${stickyShadowClass}`}
              >
                科目名稱
              </th>
              {months.map((m, i) => {
                const isHighlighted = targetMonthIndex === i
                return (
                  <React.Fragment key={m}>
                    <th
                      ref={(el) => {
                        monthHeaderRefs.current[i] = el
                      }}
                      className={`px-4 py-3.5 text-right font-semibold text-xs uppercase tracking-wider border-b border-stone-200 whitespace-nowrap ${
                        isHighlighted ? 'bg-amber-100/80 text-amber-900 border-l border-amber-300 font-black' : ''
                      }`}
                    >
                      {m}
                    </th>
                    {/* % column header next to selected month */}
                    {isHighlighted && (
                      <th className="px-3 py-3.5 text-right font-black text-xs uppercase tracking-wider bg-amber-200/80 text-amber-950 border-b border-r border-amber-300 font-mono whitespace-nowrap">
                        {m}占比 (%)
                      </th>
                    )}
                  </React.Fragment>
                )
              })}
              {targetMonthIndex === null && (
                <th className="px-4 py-3.5 text-right font-black text-xs uppercase tracking-wider bg-amber-100 text-amber-950 border-b border-x border-amber-300 whitespace-nowrap">
                  年度占比 (%)
                </th>
              )}
              <th
                ref={totalHeaderRef}
                className="px-5 py-3.5 text-right font-semibold text-xs uppercase tracking-wider border-b border-stone-200 whitespace-nowrap"
              >
                總計
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={colSpanCount} className="px-5 py-2.5 font-bold bg-emerald-50/60 text-emerald-800 text-xs uppercase tracking-wider border-b border-stone-200">
                <span className="sticky left-5 inline-block">一、營業收入 (收入合計 100.00%)</span>
              </td>
            </tr>
            {data.income.length > 0 ? (
              data.income.map((row) => renderRow(row, 'income'))
            ) : (
              <tr>
                <td colSpan={colSpanCount} className="px-5 py-3 text-center text-stone-400">
                  無收入資料
                </td>
              </tr>
            )}
            {renderTotalRow('營業收入合計 (實際總收入)', data.totalIncome, 'income')}

            <tr>
              <td colSpan={colSpanCount} className="px-5 py-2.5 font-bold bg-red-50/60 text-red-800 text-xs uppercase tracking-wider border-b border-stone-200">
                <span className="sticky left-5 inline-block">二、營業支出 (支出小計 100.00%)</span>
              </td>
            </tr>
            {data.expenses.length > 0 ? (
              data.expenses.map((row) => renderRow(row, 'expense'))
            ) : (
              <tr>
                <td colSpan={colSpanCount} className="px-5 py-3 text-center text-stone-400">
                  無支出資料
                </td>
              </tr>
            )}
            {renderTotalRow('營業支出小計', data.totalExpenses, 'expense')}

            {renderTotalRow('三、本期損益 (收益淨額)', data.netIncome, 'net')}
          </tbody>
        </table>
      </div>
    </div>
  )
}
