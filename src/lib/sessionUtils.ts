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
