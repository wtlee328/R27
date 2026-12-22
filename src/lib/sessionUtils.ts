import type { Contract, Customer, LessonRecord } from '../types'

/**
 * 計算單一學員在系統銷課紀錄 (lessonRecords) 中的累計上課堂數。
 * 統一適用於：客戶檔案管理列表、學員詳細資料、教練詳情、營運分析。
 */
export function calculateCustomerLessonSessions(
  customerId: string,
  lessons: LessonRecord[]
): number {
  const custLessons = lessons.filter(
    (l) =>
      (l.customerId === customerId ||
        (Array.isArray(l.attendingCustomerIds) && l.attendingCustomerIds.includes(customerId))) &&
      Boolean(l.sessionDate || l.date)
  )

  return custLessons.reduce((sum, l) => {
    const attendeeCount =
      Array.isArray(l.attendingCustomerIds) && l.attendingCustomerIds.length > 0
        ? l.attendingCustomerIds.length
        : 1

    if (Array.isArray(l.deductions) && l.deductions.length > 0) {
      const custDed = l.deductions.find((d: any) => d.customerId === customerId)
      if (custDed) {
        const amt =
          typeof custDed.sessionAmount === 'number'
            ? custDed.sessionAmount
            : typeof (custDed as any).amount === 'number'
              ? (custDed as any).amount
              : 0
        if (amt > 0) {
          if (attendeeCount > 1 && amt === l.sessionAmount && l.sessionAmount > 1) {
            return sum + Math.max(1, Math.round(l.sessionAmount / attendeeCount))
          }
          return sum + amt
        }
      }
    }

    if (attendeeCount > 1 && typeof l.sessionAmount === 'number' && l.sessionAmount > 1) {
      return sum + Math.max(1, Math.round(l.sessionAmount / attendeeCount))
    }

    return sum + Number(l.sessionAmount || 1)
  }, 0)
}

function isContractMember(con: Contract, customerId: string): boolean {
  if (!con || !customerId) return false
  if (con.customerId === customerId) return true
  if (con.sharedWithCustomerId === customerId) return true
  if (Array.isArray(con.customerIds) && con.customerIds.includes(customerId)) return true
  if (con.groupMemberQuotas && customerId in con.groupMemberQuotas) return true
  return false
}

/**
 * 計算學員的「歷史總堂數」= 系統實際累計銷課堂數 + 系統外既有歷史堂數 (customer.historicalSessions)。
 * 優先使用 lessonRecords 計算；若 lessons 尚未載入或未提供，則 fallback 至合約已使用堂數。
 */
export function calculateCustomerHistoricalSessions(
  customer: Pick<Customer, 'id' | 'historicalSessions'>,
  lessons?: LessonRecord[],
  contracts: Contract[] = []
): number {
  let systemSessions: number

  if (lessons && lessons.length > 0) {
    systemSessions = calculateCustomerLessonSessions(customer.id, lessons)
  } else {
    const custContracts = contracts.filter((con) => isContractMember(con, customer.id))
    systemSessions = custContracts.reduce((sum, con) => {
      if (con.contractType === 'group' && con.groupMemberQuotas?.[customer.id]) {
        const q = con.groupMemberQuotas[customer.id]
        const total = typeof q === 'object' && q !== null ? q.totalSessions || 0 : con.totalSessions || 0
        const rem = typeof q === 'object' && q !== null ? q.remainingSessions || 0 : Number(q || 0)
        return sum + Math.max(0, total - rem)
      }
      return sum + Math.max(0, (con.totalSessions || 0) - (con.remainingSessions || 0))
    }, 0)
  }

  return systemSessions + Number(customer.historicalSessions || 0)
}

function toLocalYmd(val: any): string {
  if (!val) return ''
  if (typeof val === 'string') {
    const m = val.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) return `${m[1]}-${m[2]}-${m[3]}`
  }
  const d: Date =
    val instanceof Date
      ? val
      : typeof val?.toDate === 'function'
        ? val.toDate()
        : new Date(val)
  if (isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * 偵測同一合約、同一天、且出席學員有重疊的既有銷課紀錄（不論由哪位教練建立）。
 * 共享合約不同成員同天各自上課不會誤報；同合約同學員（含團體/雙人合約）同天重複銷課會被即時攔截。
 */
export function findDuplicateSameDayLessons(params: {
  records: LessonRecord[]
  contractId: string
  sessionDate: any
  attendeeIds: string[]
  excludeRecordId?: string
}): LessonRecord[] {
  const { records, contractId, sessionDate, attendeeIds, excludeRecordId } = params
  if (!contractId || !sessionDate || !Array.isArray(records) || records.length === 0) {
    return []
  }
  const targetYmd = toLocalYmd(sessionDate)
  if (!targetYmd) return []

  const attendeeSet = new Set(attendeeIds.filter(Boolean))

  return records.filter((r) => {
    if (excludeRecordId && r.id === excludeRecordId) return false
    const recordContracts = new Set<string>()
    if (r.contractId) recordContracts.add(r.contractId)
    if (Array.isArray(r.deductions)) {
      r.deductions.forEach((d) => {
        if (d.contractId) recordContracts.add(d.contractId)
      })
    }
    if (!recordContracts.has(contractId)) return false

    if (toLocalYmd(r.sessionDate || (r as any).date) !== targetYmd) return false

    if (attendeeSet.size === 0) return true
    const recAttendees =
      Array.isArray(r.attendingCustomerIds) && r.attendingCustomerIds.length > 0
        ? r.attendingCustomerIds
        : r.customerId
          ? [r.customerId]
          : []
    return recAttendees.some((id) => attendeeSet.has(id))
  })
}
