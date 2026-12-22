import type { Contract, Customer } from '../types'

/**
 * 判斷合約是否為目前有效（進行中）的合約。
 * 只有 active / expiring 會納入「專屬學員名單」的合約判斷。
 */
export function isActiveContract(contract: Contract): boolean {
  return contract.status === 'active' || contract.status === 'expiring'
}

/**
 * 取得合約內所有不重複的學員 ID。
 */
export function getContractMemberIds(contract: Contract): string[] {
  const memberSet = new Set<string>()
  if (Array.isArray(contract.customerIds) && contract.customerIds.length > 0) {
    contract.customerIds.forEach((id) => {
      if (id) memberSet.add(id)
    })
  }
  if (contract.customerId) memberSet.add(contract.customerId)
  if (contract.primaryCustomerId) memberSet.add(contract.primaryCustomerId)
  if (contract.sharedWithCustomerId) memberSet.add(contract.sharedWithCustomerId)
  if (contract.partnerId) memberSet.add(contract.partnerId)
  if (contract.groupMemberQuotas) {
    Object.keys(contract.groupMemberQuotas).forEach((id) => {
      if (id) memberSet.add(id)
    })
  }
  return Array.from(memberSet)
}

/**
 * 取得「特定合約 × 特定學員」的唯一專屬教練 ID（Single Source of Truth）。
 *
 * 優先順序：
 * 1. studentTrainers[memberId]（單一真相來源）
 * 2. 尚未補齊 studentTrainers 的舊雙人合約，非主約人 fallback 到 secondaryTrainerId
 * 3. fallback 到合約主教練 trainerId
 */
export function getAssignedTrainerForContractMember(
  contract: Contract,
  memberId: string
): string | null {
  if (contract.studentTrainers?.[memberId]) {
    return contract.studentTrainers[memberId]
  }
  const primaryId = contract.primaryCustomerId || contract.customerId
  if (
    contract.contractType === 'dual' &&
    memberId !== primaryId &&
    contract.secondaryTrainerId
  ) {
    return contract.secondaryTrainerId
  }
  return contract.trainerId || null
}

/**
 * 判斷指定教練是否負責該合約中的至少一位學員。
 */
export function isTrainerAssignedToContract(
  contract: Contract,
  trainerId: string
): boolean {
  const memberIds = getContractMemberIds(contract)
  if (memberIds.length === 0) {
    return contract.trainerId === trainerId
  }
  return memberIds.some(
    (mId) => getAssignedTrainerForContractMember(contract, mId) === trainerId
  )
}

/**
 * 判斷指定學員在指定合約中是否歸屬指定教練。
 */
export function isContractAssignedToTrainerForStudent(
  contract: Contract,
  studentId: string,
  trainerId: string
): boolean {
  const memberIds = getContractMemberIds(contract)
  if (!memberIds.includes(studentId)) return false
  return getAssignedTrainerForContractMember(contract, studentId) === trainerId
}

/**
 * 取得教練的專屬學員 ID 集合：
 * - 有進行中合約的學員：依每份進行中合約的專屬教練判斷（允許複數合約有多位教練）
 * - 無任何進行中合約的學員：fallback 到學員個人檔案 customer.trainerId
 */
export function getTrainerStudentIds(
  trainerId: string,
  customers: Customer[],
  contracts: Contract[]
): Set<string> {
  const activeContracts = contracts.filter(isActiveContract)
  const customersWithActiveContracts = new Set<string>()
  const assignedStudentIds = new Set<string>()

  activeContracts.forEach((con) => {
    const memberIds = getContractMemberIds(con)
    memberIds.forEach((mId) => {
      customersWithActiveContracts.add(mId)
      if (getAssignedTrainerForContractMember(con, mId) === trainerId) {
        assignedStudentIds.add(mId)
      }
    })
  })

  customers.forEach((c) => {
    if (!customersWithActiveContracts.has(c.id) && c.trainerId === trainerId) {
      assignedStudentIds.add(c.id)
    }
  })

  return assignedStudentIds
}

/**
 * 取得某位學員歸屬指定教練的合約列表。
 * 若有複數合約分屬不同教練，只會回傳屬於該教練的合約。
 */
export function getTrainerContractsForStudent(
  trainerId: string,
  studentId: string,
  contracts: Contract[],
  options: { activeOnly?: boolean } = {}
): Contract[] {
  const { activeOnly = false } = options
  return contracts.filter((con) => {
    if (activeOnly && !isActiveContract(con)) return false
    return isContractAssignedToTrainerForStudent(con, studentId, trainerId)
  })
}
