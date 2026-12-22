import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { format } from 'date-fns'
import {
  RiCalendarCheckLine,
  RiAddLine,
  RiArrowLeftLine,
  RiUser3Line,
  RiRefreshLine,
  RiSearchLine,
  RiArrowRightSLine,
  RiArrowLeftSLine,
  RiCheckLine,
  RiAlertLine,
  RiTimeLine,
  RiCloseLine,
  RiUserSharedLine,
  RiFileTextLine,
  RiUserLine,
  RiCalendarLine,
  RiInformationLine,
  RiLoader4Line,
  RiLockLine,
  RiArrowUpDownLine,
  RiArrowDownSLine,
  RiPieChartLine,
  RiChat1Line,
  RiEditLine,
} from '@remixicon/react'
import { toast } from 'sonner'
import type { LessonRecord } from '@/types'
import { useLessonRecords } from '@/hooks/useLessonRecords'
import { useCustomers } from '@/hooks/useCustomers'
import { useContracts } from '@/hooks/useContracts'
import { useTrainers } from '@/hooks/useTrainers'
import { useAuthStore } from '@/stores/authStore'
import { useTrainerProfileStore } from '@/stores/trainerProfileStore'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { YearMonthPicker } from '@/components/shared/YearMonthPicker'
import { cn } from '@/lib/utils'
import { findDuplicateSameDayLessons } from '@/lib/sessionUtils'

import type { Customer, Contract } from '@/types'
// LessonRecord already imported above

export default function TrainerLessonsPage() {
  const { user } = useAuthStore()
  const { selectedTrainerId: activeTrainerId } = useTrainerProfileStore()
  const currentTrainerId = activeTrainerId || (user?.role === 'trainer' ? user?.trainerId : null)

  const { records, loading: recordsLoading, createRecord, updateRecordNotes } = useLessonRecords()
  const { customers, contracts: venueContracts, loading: customersLoading } = useCustomers()
  const { trainers, loading: trainersLoading } = useTrainers()

  const [isRecording, setIsRecording] = useState(false)
  // Selected record for slide-in detail panel
  const [selectedRecord, setSelectedRecord] = useState<LessonRecord | null>(null)
  const [isPanelVisible, setIsPanelVisible] = useState(false)
  const [isEditingNotes, setIsEditingNotes] = useState(false)
  const [editingNotesText, setEditingNotesText] = useState('')
  const [isSavingNotes, setIsSavingNotes] = useState(false)

  const handleClosePanel = useCallback(() => {
    setIsPanelVisible(false)
    setIsEditingNotes(false)
    setTimeout(() => {
      setSelectedRecord(null)
      setEditingNotesText('')
    }, 300)
  }, [])

  const handleSaveNotes = async () => {
    if (!selectedRecord) return
    setIsSavingNotes(true)
    try {
      await updateRecordNotes(selectedRecord.id, editingNotesText)
      const trimmed = editingNotesText.trim()
      setSelectedRecord(prev => prev ? { ...prev, notes: trimmed } : null)
      setIsEditingNotes(false)
      toast.success('課程備註已更新')
    } catch (err: any) {
      console.error('儲存課程備註失敗:', err)
      toast.error(err.message || '更新備註失敗，請稍後再試')
    } finally {
      setIsSavingNotes(false)
    }
  }

  const panelRef = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(1) // 1: Select Customer, 2: Select Contract & Trainer & Details

  // Filter records for current trainer (only actual teaching trainer)
  const myRecords = useMemo(() => {
    if (!currentTrainerId) return records
    return records.filter(r => r.trainerId === currentTrainerId)
  }, [records, currentTrainerId])

  // Date filtering state for top metrics & lesson records (Default: current year & current month)
  const [metricsYear, setMetricsYear] = useState(() => new Date().getFullYear())
  const [metricsMonth, setMetricsMonth] = useState<number | 'all'>(() => new Date().getMonth() + 1)

  // Dynamically compute available years based on records and current date
  const availableYears = useMemo(() => {
    const currentYear = new Date().getFullYear()
    const yearsSet = new Set<number>([currentYear - 2, currentYear - 1, currentYear, currentYear + 1])
    myRecords.forEach(r => {
      const d = r.sessionDate || (r as any).date
      if (d) {
        const dateObj = d.toDate ? d.toDate() : new Date(d)
        if (!isNaN(dateObj.getTime())) {
          yearsSet.add(dateObj.getFullYear())
        }
      }
    })
    return Array.from(yearsSet).sort((a, b) => b - a)
  }, [myRecords])

  const isCurrentYearMonth = useMemo(() => {
    const now = new Date()
    return metricsYear === now.getFullYear() && metricsMonth === (now.getMonth() + 1)
  }, [metricsYear, metricsMonth])

  const handlePrevMonth = useCallback(() => {
    if (metricsMonth === 'all') {
      setMetricsYear(y => y - 1)
    } else if (metricsMonth === 1) {
      setMetricsYear(y => y - 1)
      setMetricsMonth(12)
    } else {
      setMetricsMonth(m => (m as number) - 1)
    }
  }, [metricsMonth])

  const handleNextMonth = useCallback(() => {
    if (metricsMonth === 'all') {
      setMetricsYear(y => y + 1)
    } else if (metricsMonth === 12) {
      setMetricsYear(y => y + 1)
      setMetricsMonth(1)
    } else {
      setMetricsMonth(m => (m as number) + 1)
    }
  }, [metricsMonth])

  const handleGoToCurrentMonth = useCallback(() => {
    const now = new Date()
    setMetricsYear(now.getFullYear())
    setMetricsMonth(now.getMonth() + 1)
  }, [])

  // 1. Monthly total used sessions for current trainer in metricsYear & metricsMonth (Actual sessions)
  const monthlyLessonsCount = useMemo(() => {
    return myRecords.reduce((sum, r) => {
      const dateVal = r.sessionDate || (r as any).date
      if (!dateVal) return sum
      const d = dateVal.toDate ? dateVal.toDate() : new Date(dateVal)
      if (d.getFullYear() === metricsYear) {
        if (metricsMonth === 'all' || (d.getMonth() + 1) === metricsMonth) {
          return sum + 1
        }
      }
      return sum
    }, 0)
  }, [myRecords, metricsYear, metricsMonth])

  // 2. Yearly total used sessions for current trainer in metricsYear (Actual sessions)
  const yearlyLessonsCount = useMemo(() => {
    return myRecords.reduce((sum, r) => {
      const dateVal = r.sessionDate || (r as any).date
      if (!dateVal) return sum
      const d = dateVal.toDate ? dateVal.toDate() : new Date(dateVal)
      if (d.getFullYear() === metricsYear) {
        return sum + 1
      }
      return sum
    }, 0)
  }, [myRecords, metricsYear])

  // Filter all contracts where current trainer is assigned
  const myTrainerContracts = useMemo(() => {
    if (!currentTrainerId) return []
    return venueContracts.filter(c => 
      c.trainerId === currentTrainerId || 
      c.secondaryTrainerId === currentTrainerId ||
      (c.studentTrainers && Object.values(c.studentTrainers).includes(currentTrainerId))
    )
  }, [venueContracts, currentTrainerId])

  // 3. Total remaining sessions across trainer's contracts
  const totalRemainingLessonsCount = useMemo(() => {
    return myTrainerContracts.reduce((sum, c) => {
      if (c.status === 'cancelled' || c.status === 'completed' || c.status === 'expired') return sum
      return sum + Number(c.remainingSessions || 0)
    }, 0)
  }, [myTrainerContracts])

  // Contract type filter state (all, single, dual, shared, group)
  const [contractTypeFilter, setContractTypeFilter] = useState<'all' | 'single' | 'dual' | 'shared' | 'group'>('all')

  // Keyword search & notes filter state
  const [notesFilter, setNotesFilter] = useState<'all' | 'has_notes' | 'no_notes'>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Sorting states for lesson records (Date, Student Name)
  const [sortBy, setSortBy] = useState<'date' | 'name'>('date')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  // Helper to determine contract type for a record
  const getRecordContractType = useCallback((r: LessonRecord) => {
    const contract = venueContracts.find(c => c.id === r.contractId)
    if (contract) {
      if (contract.contractType) return contract.contractType
      if (contract.groupMemberQuotas || contract.contractType === 'group') return 'group'
      if (contract.contractType === 'shared' || (Array.isArray(contract.customerIds) && contract.customerIds.length >= 3)) return 'shared'
      if (contract.contractType === 'dual' || !!contract.sharedWithCustomerId) return 'dual'
      return 'single'
    }
    const count = r.attendingCustomerIds?.length || 1
    if (count > 2) return 'group'
    if (count === 2) return 'dual'
    return 'single'
  }, [venueContracts])

  // Expandable Breakdown State for top metrics ('monthly' | 'yearly' | 'remaining' | null)
  const [expandedMetric, setExpandedMetric] = useState<'monthly' | 'yearly' | 'remaining' | null>(null)

  const monthlyRecords = useMemo(() => {
    return myRecords.filter(r => {
      const dateVal = r.sessionDate || (r as any).date
      if (!dateVal) return false
      const d = dateVal.toDate ? dateVal.toDate() : new Date(dateVal)
      if (d.getFullYear() !== metricsYear) return false
      if (metricsMonth !== 'all' && (d.getMonth() + 1) !== metricsMonth) return false
      return true
    })
  }, [myRecords, metricsYear, metricsMonth])

  const yearlyRecords = useMemo(() => {
    return myRecords.filter(r => {
      const dateVal = r.sessionDate || (r as any).date
      if (!dateVal) return false
      const d = dateVal.toDate ? dateVal.toDate() : new Date(dateVal)
      return d.getFullYear() === metricsYear
    })
  }, [myRecords, metricsYear])

  const calculateBreakdown = useCallback((recordList: LessonRecord[]) => {
    const categories = {
      single: { nominal: 0, actual: 0, count: 0 },
      dual:   { nominal: 0, actual: 0, count: 0 },
      shared: { nominal: 0, actual: 0, count: 0 },
      group:  { nominal: 0, actual: 0, count: 0 },
    }

    recordList.forEach(r => {
      const cType = getRecordContractType(r) as 'single' | 'dual' | 'shared' | 'group'
      const attendeeCount = Array.isArray(r.attendingCustomerIds) && r.attendingCustomerIds.length > 0
        ? r.attendingCustomerIds.length
        : 1
      
      // 名目銷課堂數：依上課人數計算，例如 3 人一起上課 = 3 堂
      const nominalSessions = Number(r.sessionAmount || attendeeCount || 1)
      // 實際銷課堂數：一次團體課不論幾人上課皆算 1 堂
      const actualSessions = 1

      if (categories[cType]) {
        categories[cType].nominal += nominalSessions
        categories[cType].actual += actualSessions
        categories[cType].count += 1
      }
    })

    const totalNominal = Object.values(categories).reduce((sum, c) => sum + c.nominal, 0)
    const totalActual = Object.values(categories).reduce((sum, c) => sum + c.actual, 0)

    return {
      categories,
      totalNominal,
      totalActual,
    }
  }, [getRecordContractType])

  const monthlyBreakdown = useMemo(() => calculateBreakdown(monthlyRecords), [calculateBreakdown, monthlyRecords])
  const yearlyBreakdown = useMemo(() => calculateBreakdown(yearlyRecords), [calculateBreakdown, yearlyRecords])

  const remainingBreakdown = useMemo(() => {
    const categories = {
      single: { nominal: 0, actual: 0, count: 0 },
      dual:   { nominal: 0, actual: 0, count: 0 },
      shared: { nominal: 0, actual: 0, count: 0 },
      group:  { nominal: 0, actual: 0, count: 0 },
    }

    if (!currentTrainerId) return { categories, totalNominal: 0, totalActual: 0 }

    myTrainerContracts.forEach(c => {
      if (c.status === 'cancelled' || c.status === 'completed' || c.status === 'expired') return
      let rem = Number(c.remainingSessions || 0)
      if (rem <= 0 && c.groupMemberQuotas && Object.keys(c.groupMemberQuotas).length > 0) {
        const memberRems = Object.values(c.groupMemberQuotas).map((m: any) => Number(m?.remainingSessions || 0))
        rem = Math.max(0, ...memberRems)
      }
      if (rem <= 0) return

      let cType: 'single' | 'dual' | 'shared' | 'group'
      if (c.contractType === 'group' || !!c.groupMemberQuotas) cType = 'group'
      else if (c.contractType === 'shared' || (Array.isArray(c.customerIds) && c.customerIds.length >= 3 && c.contractType !== 'group')) cType = 'shared'
      else if (c.contractType === 'dual' || (!!c.sharedWithCustomerId && c.contractType !== 'shared')) cType = 'dual'
      else cType = 'single'

      let nominalRem = rem
      let actualRem = rem

      if (cType === 'group') {
        const memberCount = Math.max(
          1,
          c.groupMemberQuotas
            ? Object.keys(c.groupMemberQuotas).length
            : (Array.isArray(c.customerIds) && c.customerIds.length > 0 ? c.customerIds.length : (c.maxAttendees || 3))
        )
        // 名目剩餘：合約人數 x 剩餘堂數
        nominalRem = memberCount * rem
        // 實際剩餘：一次團體課不論幾人上課皆算 1 堂
        actualRem = rem
      }

      if (categories[cType]) {
        categories[cType].nominal += nominalRem
        categories[cType].actual += actualRem
        categories[cType].count += 1
      }
    })

    const totalNominal = Object.values(categories).reduce((sum, c) => sum + c.nominal, 0)
    const totalActual = Object.values(categories).reduce((sum, c) => sum + c.actual, 0)

    return {
      categories,
      totalNominal,
      totalActual,
    }
  }, [myTrainerContracts, currentTrainerId])

  // Filter records by date (year & month), contract type, notes filter, and notes search query
  const filteredRecords = useMemo(() => {
    return myRecords.filter(r => {
      // 1. 時間段篩選 (Year & Month)
      const dateVal = r.sessionDate || (r as any).date
      if (!dateVal) return false
      const d = dateVal.toDate ? dateVal.toDate() : new Date(dateVal)
      if (d.getFullYear() !== metricsYear) return false
      if (metricsMonth !== 'all' && (d.getMonth() + 1) !== metricsMonth) return false

      // 2. 合約類型篩選
      if (contractTypeFilter !== 'all') {
        const cType = getRecordContractType(r)
        if (cType !== contractTypeFilter) return false
      }

      // 3. 備註狀態篩選
      if (notesFilter === 'has_notes') {
        if (!r.notes || !r.notes.trim()) return false
      } else if (notesFilter === 'no_notes') {
        if (r.notes && r.notes.trim()) return false
      }

      // 4. 關鍵字搜尋 (同時搜尋學員姓名與備註事項)
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const customerName = (r.customerName || '').toLowerCase()
        const attendingNames = (r.attendingCustomerNames || []).map(n => (n || '').toLowerCase()).join(' ')
        const notes = (r.notes || '').toLowerCase()

        const matchesCustomer = customerName.includes(q) || attendingNames.includes(q)
        const matchesNotes = notes.includes(q)

        if (!matchesCustomer && !matchesNotes) return false
      }

      return true
    })
  }, [myRecords, metricsYear, metricsMonth, contractTypeFilter, notesFilter, searchQuery, getRecordContractType])

  const sortedRecords = useMemo(() => {
    return [...filteredRecords].sort((a, b) => {
      if (sortBy === 'date') {
        const timeA = a.sessionDate
          ? ((a.sessionDate as any).toMillis ? (a.sessionDate as any).toMillis() : new Date(a.sessionDate as any).getTime())
          : 0
        const timeB = b.sessionDate
          ? ((b.sessionDate as any).toMillis ? (b.sessionDate as any).toMillis() : new Date(b.sessionDate as any).getTime())
          : 0
        return sortOrder === 'desc' ? timeB - timeA : timeA - timeB
      } else {
        const nameA = a.attendingCustomerNames && a.attendingCustomerNames.length > 0
          ? a.attendingCustomerNames.join('、')
          : (a.customerName || '')
        const nameB = b.attendingCustomerNames && b.attendingCustomerNames.length > 0
          ? b.attendingCustomerNames.join('、')
          : (b.customerName || '')
        const cmp = nameA.localeCompare(nameB, 'zh-Hant')
        return sortOrder === 'desc' ? -cmp : cmp
      }
    })
  }, [filteredRecords, sortBy, sortOrder])

  // Form states
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [selectedContractId, setSelectedContractId] = useState('')
  const [selectedTrainerId, setSelectedTrainerId] = useState('')
  const [sessionAmount, setSessionAmount] = useState(1)
  const [sessionDate, setSessionDate] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [notes, setNotes] = useState('')
  const [attendingCustomerIds, setAttendingCustomerIds] = useState<string[]>([])

  // Mode and Search states
  const [entryMode, setEntryMode] = useState<'regular' | 'substitute'>('regular')
  const [selectedSubstitutedTrainerId, setSelectedSubstitutedTrainerId] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')

  // Fetch contracts for the selected customer
  const { contracts, loading: contractsLoading } = useContracts(selectedCustomerId)

  const currentTrainerName = useMemo(() => {
    if (!currentTrainerId) return ''
    return trainers.find(t => t.id === currentTrainerId)?.name || user?.displayName || user?.email || '當前教練'
  }, [trainers, currentTrainerId, user])

  const selectedCustomer = useMemo(() => {
    return customers.find(c => c.id === selectedCustomerId)
  }, [customers, selectedCustomerId])

  const selectedContract = useMemo(() => {
    return contracts.find(c => c.id === selectedContractId)
  }, [contracts, selectedContractId])

  const contractPrimaryTrainer = useMemo(() => {
    if (!selectedContract) return null
    const assignedContractTrainerId = (() => {
      if (selectedContract.contractType === 'shared' && selectedContract.studentTrainers?.[selectedCustomerId]) {
        return selectedContract.studentTrainers[selectedCustomerId]
      }
      if (selectedContract.contractType === 'dual') {
        const isPrimary = selectedCustomerId === (selectedContract.customerId || selectedContract.primaryCustomerId)
        if (!isPrimary && selectedContract.secondaryTrainerId) {
          return selectedContract.secondaryTrainerId
        }
        if (selectedContract.studentTrainers?.[selectedCustomerId]) {
          return selectedContract.studentTrainers[selectedCustomerId]
        }
      }
      return selectedContract.trainerId
    })()
    return trainers.find(t => t.id === assignedContractTrainerId) || trainers.find(t => t.id === selectedContract.trainerId)
  }, [selectedContract, selectedCustomerId, trainers])

  const isSubstituteTeaching = useMemo(() => {
    if (!selectedContract || !selectedTrainerId) return false
    const assignedContractTrainerId = (() => {
      if (selectedContract.contractType === 'shared' && selectedContract.studentTrainers?.[selectedCustomerId]) {
        return selectedContract.studentTrainers[selectedCustomerId]
      }
      if (selectedContract.contractType === 'dual') {
        const isPrimary = selectedCustomerId === (selectedContract.customerId || selectedContract.primaryCustomerId)
        if (!isPrimary && selectedContract.secondaryTrainerId) {
          return selectedContract.secondaryTrainerId
        }
        if (selectedContract.studentTrainers?.[selectedCustomerId]) {
          return selectedContract.studentTrainers[selectedCustomerId]
        }
      }
      return selectedContract.trainerId
    })()
    return selectedTrainerId !== assignedContractTrainerId
  }, [selectedContract, selectedTrainerId, selectedCustomerId])

  // Active contract summary for each customer
  const customerContractMap = useMemo(() => {
    const map = new Map<string, { activeCount: number; remainingTotal: number }>()
    venueContracts.forEach((c) => {
      if (c.remainingSessions > 0) {
        const cIds = new Set<string>()
        if (c.customerId) cIds.add(c.customerId)
        if (c.customerIds && Array.isArray(c.customerIds)) {
          c.customerIds.forEach((id) => cIds.add(id))
        }
        if (c.sharedWithCustomerId) cIds.add(c.sharedWithCustomerId)

        cIds.forEach((cid) => {
          const prev = map.get(cid) || { activeCount: 0, remainingTotal: 0 }
          map.set(cid, {
            activeCount: prev.activeCount + 1,
            remainingTotal: prev.remainingTotal + Number(c.remainingSessions || 0)
          })
        })
      }
    })
    return map
  }, [venueContracts])

  // Filter customers that belong to current trainer for regular mode
  const myCustomers = useMemo(() => {
    if (!currentTrainerId) return customers
    return customers.filter(cust => {
      // 1. Primary assigned trainer is current trainer
      if (cust.trainerId === currentTrainerId) return true
      // 2. Or has a contract where current trainer is primary, secondary, or designated in studentTrainers
      return venueContracts.some(con =>
        (con.customerId === cust.id || con.sharedWithCustomerId === cust.id || (con.customerIds && con.customerIds.includes(cust.id))) &&
        (con.trainerId === currentTrainerId || con.secondaryTrainerId === currentTrainerId || (con.studentTrainers && con.studentTrainers[cust.id] === currentTrainerId))
      )
    })
  }, [customers, venueContracts, currentTrainerId])

  // Customer IDs for a specific substituted trainer
  const substitutedTrainerCustomerIds = useMemo(() => {
    if (!selectedSubstitutedTrainerId) return new Set<string>()
    const set = new Set<string>()
    venueContracts.forEach((c) => {
      const isSubscribedTrainer = c.trainerId === selectedSubstitutedTrainerId ||
        c.secondaryTrainerId === selectedSubstitutedTrainerId ||
        (c.studentTrainers && Object.values(c.studentTrainers).includes(selectedSubstitutedTrainerId))

      if (isSubscribedTrainer && c.remainingSessions > 0) {
        if (c.customerId) set.add(c.customerId)
        if (c.customerIds && Array.isArray(c.customerIds)) {
          c.customerIds.forEach((id) => set.add(id))
        }
        if (c.sharedWithCustomerId) set.add(c.sharedWithCustomerId)
      }
    })
    // Also include customers assigned to this trainer who have active remaining contracts
    customers.forEach((c) => {
      if (c.trainerId === selectedSubstitutedTrainerId) {
        const info = customerContractMap.get(c.id)
        if (info && info.remainingTotal > 0) {
          set.add(c.id)
        }
      }
    })
    return set
  }, [venueContracts, customers, selectedSubstitutedTrainerId, customerContractMap])

  // Filter and sort customers (Contract students prioritized!)
  const filteredAndSortedCustomers = useMemo(() => {
    // 1. Regular mode: only show current trainer's students (myCustomers)
    // 2. Substitute mode: filter strictly by selected substituted trainer's contract students
    let list = entryMode === 'substitute' ? customers : myCustomers

    if (entryMode === 'substitute') {
      if (!selectedSubstitutedTrainerId) return []
      list = list.filter((c) => substitutedTrainerCustomerIds.has(c.id))
    }

    // Filter by search keyword
    if (customerSearch.trim()) {
      const term = customerSearch.toLowerCase()
      list = list.filter(
        (c) => c.name.toLowerCase().includes(term) || (c.phone && c.phone.includes(term))
      )
    }

    // Sort: Customers with active remaining contracts prioritized first
    return [...list].sort((a, b) => {
      const infoA = customerContractMap.get(a.id)
      const infoB = customerContractMap.get(b.id)
      const hasContractA = infoA && infoA.remainingTotal > 0 ? 1 : 0
      const hasContractB = infoB && infoB.remainingTotal > 0 ? 1 : 0

      if (hasContractA !== hasContractB) {
        return hasContractB - hasContractA // Active contract students first!
      }
      return a.name.localeCompare(b.name, 'zh-Hant')
    })
  }, [customers, myCustomers, entryMode, selectedSubstitutedTrainerId, substitutedTrainerCustomerIds, customerSearch, customerContractMap])

  // Handle customer selection
  const handleSelectCustomer = (customer: Customer) => {
    setSelectedCustomerId(customer.id)
    setSelectedContractId('')
    setAttendingCustomerIds([customer.id])
    if (currentTrainerId) {
      setSelectedTrainerId(currentTrainerId)
    }
    setStep(2)
  }

  // Ensure selectedTrainerId is defaulted to logged-in coach when entering recording mode or when currentTrainerId changes
  useEffect(() => {
    if (currentTrainerId) {
      setSelectedTrainerId(currentTrainerId)
    }
  }, [currentTrainerId, isRecording])

  // Pre-select contract/trainer when contracts load
  useEffect(() => {
    if (contracts.length > 0) {
      // Find the first contract with remaining sessions
      const activeContract = contracts.find(c => c.remainingSessions > 0) || contracts[0]
      setSelectedContractId(activeContract.id)
      if (currentTrainerId) {
        setSelectedTrainerId(currentTrainerId)
      } else {
        const studentAssignedTrainer = activeContract.studentTrainers?.[selectedCustomerId]
        if (studentAssignedTrainer) {
          setSelectedTrainerId(studentAssignedTrainer)
        } else if (activeContract.trainerId) {
          setSelectedTrainerId(activeContract.trainerId)
        }
      }
    } else if (currentTrainerId) {
      setSelectedTrainerId(currentTrainerId)
    }
  }, [contracts, currentTrainerId, selectedCustomerId])

  const handleBack = () => {
    if (step === 2) {
      setStep(1)
      setSelectedCustomerId('')
      setSelectedContractId('')
      setAttendingCustomerIds([])
    } else {
      setIsRecording(false)
    }
  }

  const handleCancel = () => {
    setIsRecording(false)
    setStep(1)
    setSelectedCustomerId('')
    setSelectedContractId('')
    setAttendingCustomerIds([])
    setSessionAmount(1)
    setSessionDate(format(new Date(), 'yyyy-MM-dd'))
    setNotes('')
    setCustomerSearch('')
    setEntryMode('regular')
    setSelectedSubstitutedTrainerId('')
    if (currentTrainerId) {
      setSelectedTrainerId(currentTrainerId)
    }
  }

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmDuplicateOverride, setConfirmDuplicateOverride] = useState(false)

  const duplicateSameDayRecords = useMemo(() => {
    const isDual = selectedContract?.contractType === 'dual'
    const isGroup = selectedContract?.contractType === 'group' || !!selectedContract?.groupMemberQuotas
    let attendeeIds: string[] = []
    if (isDual && selectedContract) {
      attendeeIds =
        Array.isArray(selectedContract.customerIds) && selectedContract.customerIds.length > 0
          ? selectedContract.customerIds
          : [selectedContract.customerId, selectedContract.sharedWithCustomerId].filter(Boolean) as string[]
    } else if (isGroup) {
      attendeeIds = attendingCustomerIds
    } else if (selectedCustomerId) {
      attendeeIds = [selectedCustomerId]
    }
    return findDuplicateSameDayLessons({
      records: records || [],
      contractId: selectedContractId,
      sessionDate,
      attendeeIds,
    })
  }, [records, selectedContract, selectedContractId, sessionDate, attendingCustomerIds, selectedCustomerId])

  useEffect(() => {
    setConfirmDuplicateOverride(false)
  }, [selectedContractId, sessionDate, selectedCustomerId])

  const crossTrainerWarning = useMemo(() => {
    if (!selectedContract || !selectedTrainerId) return null
    const assignedTrainerId =
      selectedContract.studentTrainers?.[selectedCustomerId] ||
      selectedContract.trainerId
    if (!assignedTrainerId || assignedTrainerId === selectedTrainerId) return null
    const assignedName = trainers.find((t) => t.id === assignedTrainerId)?.name || '專屬教練'
    const selectedName = trainers.find((t) => t.id === selectedTrainerId)?.name || '目前教練'
    return { assignedName, selectedName }
  }, [selectedContract, selectedTrainerId, selectedCustomerId, trainers])

  const handleSubmit = async () => {
    if (!selectedCustomerId || !selectedContractId || !selectedTrainerId) {
      setSubmitError('請填寫所有必填欄位')
      return
    }
    if (duplicateSameDayRecords.length > 0 && !confirmDuplicateOverride) {
      setSubmitError('偵測到同日重複銷課，請先確認並勾選「我已確認此為當日加課，並非重複銷課」')
      return
    }

    const isDual = selectedContract?.contractType === 'dual'
    const isGroup = selectedContract?.contractType === 'group' || !!selectedContract?.groupMemberQuotas
    const isShared = selectedContract?.contractType === 'shared'

    let attendees = attendingCustomerIds
    if (isDual) {
      const dualPartners = Array.isArray(selectedContract?.customerIds) && selectedContract!.customerIds.length > 0
        ? selectedContract!.customerIds
        : [selectedContract!.customerId, selectedContract!.sharedWithCustomerId].filter(Boolean) as string[]
      attendees = dualPartners
      if (attendees.length < 2) {
        setSubmitError('雙人合約必須由 2 位學員同時出席')
        return
      }
    } else if (isGroup) {
      if (attendees.length === 0) {
        setSubmitError('團體合約請至少勾選一位實際出席學員')
        return
      }
    } else {
      // Single and Shared contract: 1-on-1 for the selected customer!
      attendees = [selectedCustomerId]
    }

    const perStudentSessionAmount = isDual ? 1 : (Number(sessionAmount) || 1)

    // Build per-student deductions
    const deductions = attendees.map(studentId => {
      const cust = customers.find(c => c.id === studentId)
      return {
        customerId: studentId,
        customerName: cust?.name || '',
        contractId: selectedContractId,
        sessionAmount: perStudentSessionAmount,
      }
    })

    const totalRecordSessionAmount = isDual
      ? 1
      : isGroup
      ? perStudentSessionAmount * attendees.length
      : perStudentSessionAmount

    if (selectedContract) {
      if (isGroup && selectedContract.groupMemberQuotas) {
        for (const studentId of attendees) {
          const cust = customers.find(c => c.id === studentId)
          const q = selectedContract.groupMemberQuotas[studentId]
          if (q && q.remainingSessions < perStudentSessionAmount) {
            setSubmitError(`學員 ${cust?.name || ''} 的個人剩餘堂數不足（現有 ${q.remainingSessions} 堂）`)
            return
          }
        }
      } else if (selectedContract.remainingSessions < totalRecordSessionAmount) {
        setSubmitError(`合約剩餘堂數不足（剩餘 ${selectedContract.remainingSessions} 堂，需要 ${totalRecordSessionAmount} 堂）`)
        return
      }
    }

    setSubmitting(true)
    setSubmitError(null)

    try {
      await createRecord({
        customerId: selectedCustomerId,
        customerName: selectedCustomer?.name || '',
        contractId: selectedContractId,
        trainerId: selectedTrainerId,
        sessionDate: (() => {
          const [y, m, d] = sessionDate.split('-').map(Number)
          return new Date(y, m - 1, d)
        })(),
        sessionAmount: totalRecordSessionAmount,
        notes,
        attendingCustomerIds: attendees,
        deductions,
      })
      handleCancel()
    } catch (err: any) {
      console.error(err)
      setSubmitError(err.message || '新增銷課紀錄失敗')
    } finally {
      setSubmitting(false)
    }
  }

  // Dual contract partners
  const dualPartners = useMemo(() => {
    if (!selectedContract || selectedContract.contractType !== 'dual') return []
    const ids = Array.isArray(selectedContract.customerIds) && selectedContract.customerIds.length > 0
      ? selectedContract.customerIds
      : [selectedContract.customerId, selectedContract.sharedWithCustomerId].filter(Boolean) as string[]
    return customers.filter(c => ids.includes(c.id))
  }, [selectedContract, customers])

  // Group contract members
  const groupMembers = useMemo(() => {
    if (!selectedContract || (selectedContract.contractType !== 'group' && !selectedContract.groupMemberQuotas)) return []
    if (selectedContract.groupMemberQuotas) {
      const memberIds = Object.keys(selectedContract.groupMemberQuotas)
      return customers.filter(c => memberIds.includes(c.id))
    }
    const ids = selectedContract.customerIds || []
    return customers.filter(c => ids.includes(c.id))
  }, [selectedContract, customers])

  const formatRecordDate = (timestamp: any) => {
    if (!timestamp) return ''
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp)
    return format(date, 'yyyy/MM/dd')
  }

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-stone-900 tracking-tight flex items-center gap-2.5">
            <RiCalendarCheckLine className="w-6 h-6 text-orange-500" />
            銷課紀錄
          </h1>
          <p className="text-xs text-stone-400 font-medium mt-0.5">{currentTrainerName} 的銷課記錄</p>
        </div>
        <button
          onClick={() => setIsRecording(true)}
          className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 active:scale-95 text-white rounded-xl shadow-sm text-sm px-5 h-10 cursor-pointer font-bold transition-all duration-200"
        >
          <RiAddLine className="h-4 w-4" />
          新增銷課
        </button>
      </div>

      {/* ── Stats Cards ── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-black text-stone-400 uppercase tracking-widest">數據總覽</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-orange-600 border border-orange-200/60 font-mono">
              {metricsYear} 年 {metricsMonth === 'all' ? '全年度' : `${metricsMonth} 月`}
            </span>
          </div>

          {/* 整合型年月選擇器 */}
          <YearMonthPicker
            year={metricsYear}
            month={metricsMonth}
            onYearMonthChange={(y, m) => {
              setMetricsYear(y)
              setMetricsMonth(m)
            }}
            availableYears={availableYears}
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          {/* 本月堂數 */}
          <div
            onClick={() => setExpandedMetric(prev => prev === 'monthly' ? null : 'monthly')}
            className={cn(
              "bg-white border rounded-2xl p-4 shadow-xs cursor-pointer transition-all relative group select-none",
              expandedMetric === 'monthly'
                ? "border-orange-400 ring-2 ring-orange-300/30 bg-orange-50/20"
                : "border-stone-100 hover:border-orange-200"
            )}
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold text-stone-400 uppercase tracking-wide">
                {metricsMonth === 'all' ? '年度總堂數' : `${metricsMonth} 月堂數`}
              </p>
              <div className={cn(
                "w-5 h-5 rounded-md flex items-center justify-center transition-all duration-200",
                expandedMetric === 'monthly' ? "bg-orange-500 text-white rotate-180" : "bg-stone-100 text-stone-400 group-hover:bg-orange-100 group-hover:text-orange-600"
              )}>
                <RiArrowDownSLine className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-3xl font-black text-stone-900 font-mono mt-1 tabular-nums">
              {monthlyLessonsCount}
              <span className="text-xs font-semibold text-stone-400 ml-1">堂</span>
            </p>
            <p className="text-[10px] text-orange-600 font-bold mt-1 flex items-center gap-1">
              <span>{expandedMetric === 'monthly' ? '收起 Breakdown' : '點擊展開 Breakdown'}</span>
            </p>
          </div>

          {/* 年度累計 */}
          <div
            onClick={() => setExpandedMetric(prev => prev === 'yearly' ? null : 'yearly')}
            className={cn(
              "bg-white border rounded-2xl p-4 shadow-xs cursor-pointer transition-all relative group select-none",
              expandedMetric === 'yearly'
                ? "border-orange-400 ring-2 ring-orange-300/30 bg-orange-50/20"
                : "border-stone-100 hover:border-orange-200"
            )}
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold text-stone-400 uppercase tracking-wide">年度累計</p>
              <div className={cn(
                "w-5 h-5 rounded-md flex items-center justify-center transition-all duration-200",
                expandedMetric === 'yearly' ? "bg-orange-500 text-white rotate-180" : "bg-stone-100 text-stone-400 group-hover:bg-orange-100 group-hover:text-orange-600"
              )}>
                <RiArrowDownSLine className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-3xl font-black text-stone-900 font-mono mt-1 tabular-nums">
              {yearlyLessonsCount}
              <span className="text-xs font-semibold text-stone-400 ml-1">堂</span>
            </p>
            <p className="text-[10px] text-orange-600 font-bold mt-1 flex items-center gap-1">
              <span>{expandedMetric === 'yearly' ? '收起 Breakdown' : '點擊展開 Breakdown'}</span>
            </p>
          </div>

          {/* 剩餘堂數 */}
          <div
            onClick={() => setExpandedMetric(prev => prev === 'remaining' ? null : 'remaining')}
            className={cn(
              "bg-white border rounded-2xl p-4 shadow-xs cursor-pointer transition-all relative group select-none",
              expandedMetric === 'remaining'
                ? "border-emerald-400 ring-2 ring-emerald-300/30 bg-emerald-50/20"
                : "border-stone-100 hover:border-emerald-200"
            )}
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wide">剩餘堂數</p>
              <div className={cn(
                "w-5 h-5 rounded-md flex items-center justify-center transition-all duration-200",
                expandedMetric === 'remaining' ? "bg-emerald-500 text-white rotate-180" : "bg-stone-100 text-stone-400 group-hover:bg-emerald-100 group-hover:text-emerald-600"
              )}>
                <RiArrowDownSLine className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-3xl font-black text-emerald-600 font-mono mt-1 tabular-nums">
              {totalRemainingLessonsCount}
              <span className="text-xs font-semibold text-emerald-400 ml-1">堂</span>
            </p>
            <p className="text-[10px] text-emerald-600 font-bold mt-1 flex items-center gap-1">
              <span>{expandedMetric === 'remaining' ? '收起 Breakdown' : '點擊展開 Breakdown'}</span>
            </p>
          </div>
        </div>

        {/* ── Breakdown Expanded Section ── */}
        {expandedMetric && (() => {
          const bd = expandedMetric === 'monthly'
            ? monthlyBreakdown
            : expandedMetric === 'yearly'
            ? yearlyBreakdown
            : remainingBreakdown

          const titleText = expandedMetric === 'monthly'
            ? `${metricsYear} 年 ${metricsMonth === 'all' ? '全年度' : `${metricsMonth} 月`} 銷課合約類別 Breakdown`
            : expandedMetric === 'yearly'
            ? `${metricsYear} 年度 銷課合約類別 Breakdown`
            : `進行中合約 系統剩餘堂數 Breakdown`

          const catConfigs = [
            { key: 'single', label: '單人合約', badgeCls: 'bg-blue-100 text-blue-700 border-blue-200', note: '一對一獨立合約剩餘堂數' },
            { key: 'dual',   label: '雙人合約', badgeCls: 'bg-purple-100 text-purple-700 border-purple-200', note: '雙人合約剩餘堂數' },
            { key: 'shared', label: '共享合約', badgeCls: 'bg-amber-100 text-amber-700 border-amber-200', note: '共享合約剩餘堂數' },
            { key: 'group',  label: '團體合約', badgeCls: 'bg-emerald-100 text-emerald-700 border-emerald-200', note: '團體合約剩餘堂數' },
          ]

          return (
            <div className="bg-white border border-emerald-200 rounded-2xl p-5 shadow-sm space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <div className="flex items-center gap-2">
                  <RiPieChartLine className="w-5 h-5 text-emerald-500" />
                  <h3 className="text-sm font-bold text-stone-900">{titleText}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedMetric(null)}
                  className="text-stone-400 hover:text-stone-600 p-1 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  <RiCloseLine className="w-4 h-4" />
                </button>
              </div>

              {/* Breakdown Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-stone-100 bg-stone-50/70 text-stone-400 font-bold uppercase tracking-wider">
                      <th className="py-2.5 px-3">合約類別</th>
                      <th className="py-2.5 px-3 text-center">{expandedMetric === 'remaining' ? '名目剩餘堂數' : '名目銷課堂數 (按人數)'}</th>
                      <th className="py-2.5 px-3 text-center">{expandedMetric === 'remaining' ? '實際剩餘堂數' : '實際銷課堂數 (按次數)'}</th>
                      <th className="py-2.5 px-3 text-left">統計與計算說明</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-50 font-medium text-stone-800">
                    {catConfigs.map(cat => {
                      const data = bd.categories[cat.key as keyof typeof bd.categories]
                      return (
                        <tr key={cat.key} className="hover:bg-stone-50/50 transition-colors">
                          <td className="py-3 px-3">
                            <span className={cn("inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold border", cat.badgeCls)}>
                              {cat.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center font-bold font-mono text-stone-900 tabular-nums">
                            {data.nominal} <span className="text-[10px] text-stone-400 font-normal">堂</span>
                          </td>
                          <td className="py-3 px-3 text-center font-black font-mono text-orange-600 tabular-nums">
                            {data.actual} <span className="text-[10px] text-stone-400 font-normal">堂</span>
                          </td>
                          <td className="py-3 px-3 text-stone-400 text-[11px]">
                            {cat.note}
                          </td>
                        </tr>
                      )
                    })}
                    {/* Summary Row */}
                    <tr className="bg-orange-50/40 font-bold border-t-2 border-orange-200/80">
                      <td className="py-3 px-3 text-stone-900 font-black">總計</td>
                      <td className="py-3 px-3 text-center font-black font-mono text-stone-900 tabular-nums">
                        {bd.totalNominal} <span className="text-[10px] text-stone-500 font-normal">堂</span>
                      </td>
                      <td className="py-3 px-3 text-center font-black font-mono text-orange-600 text-sm tabular-nums">
                        {bd.totalActual} <span className="text-[10px] text-stone-500 font-normal">堂</span>
                      </td>
                      <td className="py-3 px-3 text-orange-800 text-[11px] font-semibold">
                        名目依人數累計共 {bd.totalNominal} 堂，實際開課扣抵 {bd.totalActual} 堂
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )
        })()}
      </div>

      {/* ── Records List ── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-stone-700 tracking-tight">
              {metricsYear} 年 {metricsMonth === 'all' ? '全年度' : `${metricsMonth} 月`} 銷課紀錄
            </span>
            <span className="text-[11px] font-bold text-orange-600 bg-orange-50 border border-orange-200/60 px-2 py-0.5 rounded-full font-mono">
              {sortedRecords.length} 堂
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* 合約類型篩選 */}
            <select
              value={contractTypeFilter}
              onChange={(e) => setContractTypeFilter(e.target.value as any)}
              className="h-7.5 rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-stone-200 transition-all cursor-pointer"
            >
              <option value="all">類型：全部</option>
              <option value="single">單人</option>
              <option value="dual">雙人</option>
              <option value="shared">共享</option>
              <option value="group">團體</option>
            </select>

            {/* 備註狀態篩選 */}
            <select
              value={notesFilter}
              onChange={(e) => setNotesFilter(e.target.value as any)}
              className="h-7.5 rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-stone-200 transition-all cursor-pointer"
            >
              <option value="all">備註：全部</option>
              <option value="has_notes">僅有備註</option>
              <option value="no_notes">僅無備註</option>
            </select>

            {/* 學員姓名與備註搜尋輸入框 */}
            <div className="relative w-44 sm:w-48">
              <RiSearchLine className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-stone-400 pointer-events-none" />
              <input
                type="text"
                placeholder="搜尋學員姓名、備註..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-7.5 pl-8 pr-7 text-xs font-medium bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 p-0.5 cursor-pointer"
                  title="清除搜尋"
                >
                  <RiCloseLine className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* 排序方式 */}
            <select
              value={`${sortBy}-${sortOrder}`}
              onChange={(e) => {
                const [field, order] = e.target.value.split('-') as ['date' | 'name', 'asc' | 'desc']
                setSortBy(field)
                setSortOrder(order)
              }}
              className="h-7.5 rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-stone-200 transition-all cursor-pointer"
            >
              <option value="date-desc">最新在前</option>
              <option value="date-asc">最舊在前</option>
              <option value="name-asc">學員 A→Z</option>
              <option value="name-desc">學員 Z→A</option>
            </select>
          </div>
        </div>

        {recordsLoading ? (
          <div className="py-16 text-center text-stone-400 text-sm animate-pulse">載入中...</div>
        ) : sortedRecords.length > 0 ? (
          <div className="bg-white border border-stone-100 rounded-2xl shadow-xs overflow-hidden divide-y divide-stone-50">
            {/* Table header */}
            <div className="grid grid-cols-[1.8fr_75px_85px_2fr_75px_120px_60px] gap-4 px-5 py-3 bg-stone-50/80 border-b border-stone-100">
              <button
                type="button"
                onClick={() => { if (sortBy === 'name') setSortOrder(p => p === 'asc' ? 'desc' : 'asc'); else { setSortBy('name'); setSortOrder('asc') } }}
                className="flex items-center gap-1 text-[11px] font-bold text-stone-400 uppercase tracking-wide hover:text-stone-700 text-left cursor-pointer"
              >
                學員 {sortBy === 'name' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
              </button>
              <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wide">合約</span>
              <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wide">教練</span>
              <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wide">備註事項</span>
              <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wide">累計</span>
              <button
                type="button"
                onClick={() => { if (sortBy === 'date') setSortOrder(p => p === 'asc' ? 'desc' : 'asc'); else { setSortBy('date'); setSortOrder('desc') } }}
                className="flex items-center gap-1 text-[11px] font-bold text-stone-400 uppercase tracking-wide hover:text-stone-700 text-left cursor-pointer"
              >
                日期 {sortBy === 'date' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
              </button>
              <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wide text-right">堂數</span>
            </div>

            {sortedRecords.slice(0, 50).map((record) => {
              const trainerName = trainers.find(t => t.id === record.trainerId)?.name || '—'
              const attendingNames = record.attendingCustomerNames && record.attendingCustomerNames.length > 0
                ? record.attendingCustomerNames.join('、')
                : record.customerName
              const isSubstituteRecord = record.contractTrainerId && record.contractTrainerId !== record.trainerId
              const isSelected = selectedRecord?.id === record.id

              const cType = getRecordContractType(record)
              const badgeMap = {
                group:  { label: '團體', cls: 'bg-emerald-100 text-emerald-700' },
                shared: { label: '共享', cls: 'bg-amber-100 text-amber-700' },
                dual:   { label: '雙人', cls: 'bg-purple-100 text-purple-700' },
                single: { label: '單人', cls: 'bg-blue-100 text-blue-700' },
              }
              const badge = badgeMap[cType as keyof typeof badgeMap] || badgeMap.single

              const targetCustId = record.customerId || (record.attendingCustomerIds && record.attendingCustomerIds[0])
              const cumSessions = (records || []).filter(l =>
                (l.customerId === targetCustId || (l.attendingCustomerIds && l.attendingCustomerIds.includes(targetCustId)))
              ).reduce((sum, l) => {
                const attendeeCount = Array.isArray(l.attendingCustomerIds) && l.attendingCustomerIds.length > 0 ? l.attendingCustomerIds.length : 1
                if (Array.isArray(l.deductions) && l.deductions.length > 0) {
                  const custDed = l.deductions.find((d: any) => d.customerId === targetCustId)
                  if (custDed) {
                    const amt = typeof custDed.sessionAmount === 'number' ? custDed.sessionAmount : (typeof custDed.amount === 'number' ? custDed.amount : 0)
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

              return (
                <div
                  key={record.id}
                  onClick={() => {
                    if (isSelected) {
                      handleClosePanel()
                    } else {
                      setSelectedRecord(record)
                      setIsEditingNotes(false)
                      setEditingNotesText(record.notes || '')
                      setIsPanelVisible(false)
                      requestAnimationFrame(() => {
                        requestAnimationFrame(() => setIsPanelVisible(true))
                      })
                    }
                  }}
                  className={cn(
                    "grid grid-cols-[1.8fr_75px_85px_2fr_75px_120px_60px] gap-4 px-5 py-3.5 items-center cursor-pointer transition-all group border-l-2",
                    isSelected
                      ? "bg-orange-50/60 border-l-orange-400"
                      : "hover:bg-stone-50/80 border-l-transparent"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-orange-100 flex items-center justify-center shrink-0">
                      <span className="text-xs font-black text-orange-600">{(attendingNames || '—').charAt(0)}</span>
                    </div>
                    <div className="min-w-0">
                      <div className={cn("font-semibold text-sm truncate", isSelected ? "text-orange-700" : "text-stone-800")}>{attendingNames}</div>
                      {isSubstituteRecord && (
                        <span className="text-[10px] font-bold text-amber-600">代課</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${badge.cls}`}>{badge.label}</span>
                  </div>
                  <span className="text-xs text-stone-500 font-medium truncate">{trainerName}</span>
                  
                  {/* 備註事項欄位 */}
                  <div className="min-w-0 flex items-center justify-between gap-1.5 group/note" title={record.notes || ''}>
                    <div className="min-w-0 flex items-center gap-1.5">
                      {record.notes ? (
                        <>
                          <RiChat1Line className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          <span className="text-xs text-stone-700 font-medium truncate">{record.notes}</span>
                        </>
                      ) : (
                        <span className="text-xs text-stone-300 font-normal italic">—</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedRecord(record)
                        setIsEditingNotes(true)
                        setEditingNotesText(record.notes || '')
                        setIsPanelVisible(false)
                        requestAnimationFrame(() => {
                          requestAnimationFrame(() => setIsPanelVisible(true))
                        })
                      }}
                      className="opacity-0 group-hover:opacity-100 text-stone-400 hover:text-orange-600 hover:bg-orange-50 p-1 rounded-md transition-all shrink-0 ml-auto"
                      title="編輯此筆備註"
                    >
                      <RiEditLine className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <span className="text-xs font-bold text-stone-600 font-mono">{cumSessions} 堂</span>
                  <span className="text-xs text-stone-400">{formatRecordDate(record.sessionDate)}</span>
                  <div className="flex items-center justify-end">
                    <span className={cn("text-sm font-black tabular-nums", isSelected ? "text-orange-500" : "text-orange-500")}>
                      -{record.sessionAmount}<span className="text-[10px] font-semibold text-stone-400 ml-0.5">堂</span>
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="py-20 text-center">
            <div className="w-16 h-16 rounded-2xl bg-stone-50 border border-stone-100 flex items-center justify-center mx-auto mb-4">
              <RiCalendarCheckLine className="w-7 h-7 text-stone-300" />
            </div>
            {searchQuery.trim() || contractTypeFilter !== 'all' || notesFilter !== 'all' ? (
              <>
                <p className="text-sm font-semibold text-stone-600">
                  查無符合搜尋或篩選條件的銷課紀錄
                </p>
                <p className="text-xs text-stone-400 mt-1">
                  請嘗試更換學員姓名、備註關鍵字或調整篩選條件
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setContractTypeFilter('all')
                    setNotesFilter('all')
                  }}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:text-orange-700 bg-orange-50 hover:bg-orange-100 px-3 py-1.5 rounded-xl border border-orange-200 transition-colors cursor-pointer"
                >
                  重設搜尋與篩選條件
                </button>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-stone-600">
                  {metricsYear} 年 {metricsMonth === 'all' ? '全年度' : `${metricsMonth} 月`} 尚無銷課紀錄
                </p>
                <p className="text-xs text-stone-400 mt-1">
                  可切換其他月份查看，或點擊右上角「新增銷課」開始記錄
                </p>
                {metricsMonth !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setMetricsMonth('all')}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:text-orange-700 bg-orange-50 hover:bg-orange-100 px-3 py-1.5 rounded-xl border border-orange-200 transition-colors cursor-pointer"
                  >
                    查看 {metricsYear} 全年度紀錄
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════
          Lesson Recording Modal (Desktop Centered)
      ═══════════════════════════════════════════ */}
      {isRecording && (
        <>
          {/* Backdrop */}
          <div
            onClick={handleCancel}
            style={{ animation: 'fadeIn 0.2s ease' }}
            className="fixed inset-0 bg-black/30 backdrop-blur-[2px] z-40"
          />

          {/* Modal */}
          <div
            style={{ animation: 'slideInModal 0.25s cubic-bezier(0.32, 0.72, 0, 1)' }}
            className="fixed inset-0 z-50 flex items-center justify-center p-6 pointer-events-none"
          >
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col pointer-events-auto overflow-hidden">

              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100 shrink-0">
                <div className="flex items-center gap-3">
                  {step === 2 && (
                    <button
                      onClick={handleBack}
                      className="w-8 h-8 rounded-lg bg-stone-100 hover:bg-stone-200 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <RiArrowLeftLine className="w-4 h-4 text-stone-600" />
                    </button>
                  )}
                  <div>
                    <h2 className="text-base font-black text-stone-900">
                      {step === 1 ? '新增銷課 — 選擇學員' : `新增銷課 — ${selectedCustomer?.name}`}
                    </h2>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex gap-1">
                        <div className="h-1 w-8 rounded-full bg-orange-500" />
                        <div className={cn("h-1 w-8 rounded-full transition-colors duration-300", step === 2 ? "bg-orange-500" : "bg-stone-200")} />
                      </div>
                      <span className="text-[11px] text-stone-400 font-medium">步驟 {step} / 2</span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={handleCancel}
                  className="w-8 h-8 rounded-lg bg-stone-100 hover:bg-stone-200 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RiCloseLine className="w-4 h-4 text-stone-600" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto">
                {step === 1 ? (
                  /* ── Step 1: Select Customer ── */
                  <div className="p-6 space-y-4">

                    {/* Mode Tabs */}
                    <div className="flex gap-2 p-1 bg-stone-100 rounded-xl">
                      <button
                        type="button"
                        onClick={() => { setEntryMode('regular'); setSelectedSubstitutedTrainerId('') }}
                        className={cn(
                          "flex-1 py-2 px-4 rounded-lg text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2",
                          entryMode === 'regular'
                            ? "bg-white text-stone-900 shadow-xs"
                            : "text-stone-500 hover:text-stone-700"
                        )}
                      >
                        <RiUser3Line className="w-4 h-4 text-orange-500" />
                        一般銷課（我的學員）
                      </button>
                      <button
                        type="button"
                        onClick={() => setEntryMode('substitute')}
                        className={cn(
                          "flex-1 py-2 px-4 rounded-lg text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2",
                          entryMode === 'substitute'
                            ? "bg-white text-amber-700 shadow-xs"
                            : "text-stone-500 hover:text-stone-700"
                        )}
                      >
                        <RiUserSharedLine className="w-4 h-4 text-amber-500" />
                        代課銷課
                      </button>
                    </div>

                    {/* Substitute trainer selector */}
                    {entryMode === 'substitute' && (
                      <div className="p-4 bg-amber-50 border border-amber-200/80 rounded-xl space-y-2">
                        <Label className="text-amber-800 font-bold text-xs flex items-center gap-1.5">
                          <RiUserSharedLine className="w-3.5 h-3.5" />
                          選擇被代課的教練
                        </Label>
                        <select
                          value={selectedSubstitutedTrainerId}
                          onChange={(e) => setSelectedSubstitutedTrainerId(e.target.value)}
                          className="w-full bg-white border border-amber-300 text-stone-900 px-3.5 py-2.5 rounded-lg text-sm font-medium shadow-xs focus:ring-2 focus:ring-amber-500 cursor-pointer"
                        >
                          <option value="">— 請選擇被代課的教練 —</option>
                          {trainers.filter((t) => t.id !== currentTrainerId).map((t) => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Search */}
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="搜尋學員姓名或電話..."
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        className="w-full h-10 pl-10 pr-9 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-300/50 focus:border-orange-300 text-sm placeholder:text-stone-400"
                        autoFocus
                      />
                      <RiSearchLine className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                      {customerSearch && (
                        <button onClick={() => setCustomerSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600">
                          <RiCloseLine className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {/* Customer List */}
                    {entryMode === 'substitute' && !selectedSubstitutedTrainerId ? (
                      <div className="py-12 text-center text-stone-400 text-sm space-y-2">
                        <RiUserSharedLine className="w-8 h-8 text-amber-400 mx-auto" />
                        <p>請先選擇「被代課的教練」</p>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between px-1 mb-2">
                          <span className="text-xs text-stone-400 font-semibold">
                            {entryMode === 'substitute' && selectedSubstitutedTrainerId
                              ? `${trainers.find(t => t.id === selectedSubstitutedTrainerId)?.name} 的學員`
                              : customerSearch.trim() ? '搜尋結果' : '我的學員 (有效合約優先)'}
                          </span>
                          <span className="text-xs text-stone-400">{filteredAndSortedCustomers.length} 位</span>
                        </div>
                        <div className="max-h-[380px] overflow-y-auto space-y-1 pr-1">
                          {filteredAndSortedCustomers.length > 0 ? filteredAndSortedCustomers.map((cust) => {
                            const contractInfo = customerContractMap.get(cust.id)
                            const hasActiveContract = contractInfo && contractInfo.remainingTotal > 0
                            return (
                              <button
                                key={cust.id}
                                onClick={() => handleSelectCustomer(cust)}
                                className={cn(
                                  "w-full flex items-center gap-3 px-3.5 py-3 rounded-xl border text-left cursor-pointer transition-all group",
                                  hasActiveContract
                                    ? "bg-white border-stone-100 hover:border-orange-200 hover:bg-orange-50/40"
                                    : "bg-stone-50/50 border-stone-100 hover:bg-stone-100/60"
                                )}
                              >
                                <div className={cn(
                                  "w-8 h-8 rounded-lg font-black text-sm flex items-center justify-center shrink-0 transition-all",
                                  hasActiveContract
                                    ? "bg-orange-100 text-orange-600 group-hover:bg-orange-500 group-hover:text-white"
                                    : "bg-stone-200 text-stone-500"
                                )}>
                                  {cust.name.slice(0, 1)}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="font-semibold text-stone-900 text-sm">{cust.name}</div>
                                  <div className="text-xs text-stone-400">{cust.phone || '—'}</div>
                                </div>
                                {hasActiveContract && (
                                  <span className="shrink-0 text-[11px] font-bold text-orange-600 bg-orange-50 border border-orange-200/80 rounded-lg px-2 py-0.5">
                                    剩 {contractInfo.remainingTotal} 堂
                                  </span>
                                )}
                                <RiArrowRightSLine className="h-4 w-4 text-stone-300 group-hover:text-orange-400 transition-colors shrink-0" />
                              </button>
                            )
                          }) : (
                            <div className="py-10 text-center text-stone-400 text-sm space-y-1">
                              <RiSearchLine className="w-6 h-6 text-stone-300 mx-auto" />
                              <p>找不到相符學員</p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* ── Step 2: Form ── */
                  <div className="p-6 space-y-5">

                    {/* Two-column layout for desktop */}
                    <div className="grid grid-cols-[1fr_1.1fr] gap-5">

                      {/* Left Column */}
                      <div className="space-y-4">

                        {/* Student banner */}
                        <div className="flex items-center gap-3 p-3.5 bg-orange-50 border border-orange-100 rounded-xl">
                          <div className="w-9 h-9 rounded-lg bg-orange-500 flex items-center justify-center shrink-0">
                            <span className="text-sm font-black text-white">{selectedCustomer?.name?.charAt(0) || '?'}</span>
                          </div>
                          <div>
                            <p className="font-black text-stone-900 text-sm">{selectedCustomer?.name}</p>
                            <p className="text-xs text-stone-400">{selectedCustomer?.phone || '—'}</p>
                          </div>
                        </div>

                        {/* Contracts */}
                        <div className="space-y-2">
                          <Label className="text-xs font-bold text-stone-500 uppercase tracking-widest block">選擇合約</Label>
                          {contractsLoading ? (
                            <div className="py-4 text-center text-xs text-stone-400 animate-pulse">載入合約中...</div>
                          ) : contracts.length > 0 ? (
                            <div className="space-y-2">
                              {contracts.map((contract) => {
                                const isSelected = selectedContractId === contract.id
                                const typeMap = { group: '團體', shared: '共享', dual: '雙人', single: '單人' }
                                const typeLabel = typeMap[contract.contractType as keyof typeof typeMap] || '單人'
                                const typeColorMap = {
                                  group:  'from-emerald-400 to-teal-400',
                                  shared: 'from-amber-400 to-orange-400',
                                  dual:   'from-purple-400 to-violet-400',
                                  single: 'from-blue-400 to-sky-400',
                                }
                                const typeColor = typeColorMap[contract.contractType as keyof typeof typeColorMap] || typeColorMap.single
                                const pct = contract.totalSessions > 0 ? Math.min(100, (contract.remainingSessions / contract.totalSessions) * 100) : 0
                                return (
                                  <button
                                    key={contract.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedContractId(contract.id)
                                      if (contract.contractType === 'dual') {
                                        const allIds = Array.isArray(contract.customerIds) && contract.customerIds.length > 0
                                          ? contract.customerIds
                                          : [contract.customerId, contract.sharedWithCustomerId].filter(Boolean) as string[]
                                        setAttendingCustomerIds(allIds)
                                        setSessionAmount(1)
                                      } else {
                                        setAttendingCustomerIds([selectedCustomerId])
                                        setSessionAmount(1)
                                      }
                                    }}
                                    className={cn(
                                      "w-full text-left rounded-xl border p-3 cursor-pointer transition-all",
                                      isSelected
                                        ? "border-orange-400 bg-orange-50/60 ring-1 ring-orange-300/40"
                                        : "border-stone-100 bg-white hover:border-stone-200"
                                    )}
                                  >
                                    <div className="flex items-start justify-between gap-2 mb-2">
                                      <div className="min-w-0">
                                        <div className="font-bold text-stone-900 text-sm truncate">{contract.contractNo || '未命名合約'}</div>
                                        <span className={`inline-block mt-0.5 text-[10px] font-bold text-white bg-gradient-to-r ${typeColor} px-1.5 py-0.5 rounded`}>
                                          {typeLabel}合約
                                        </span>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <div className="text-lg font-black text-stone-900 tabular-nums leading-none">{contract.remainingSessions}</div>
                                        <div className="text-[10px] text-stone-400">/ {contract.totalSessions} 堂</div>
                                      </div>
                                    </div>
                                    <div className="h-1 bg-stone-100 rounded-full overflow-hidden">
                                      <div className={`h-full rounded-full bg-gradient-to-r ${typeColor}`} style={{ width: `${pct}%` }} />
                                    </div>
                                    {isSelected && (
                                      <div className="flex justify-end mt-1.5">
                                        <span className="flex items-center gap-1 text-[10px] font-bold text-orange-600">
                                          <RiCheckLine className="h-3 w-3" />已選擇
                                        </span>
                                      </div>
                                    )}
                                  </button>
                                )
                              })}
                            </div>
                          ) : (
                            <div className="text-xs text-red-500 bg-red-50 border border-red-100 rounded-xl p-3.5 flex items-center gap-2">
                              <RiAlertLine className="h-4 w-4 shrink-0" />
                              <span>該學員沒有可用的有效合約，請聯絡管理員新增。</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right Column */}
                      <div className="space-y-4">

                        {/* Contract attendee info */}
                        {selectedContract && (
                          <>
                            {selectedContract.contractType === 'dual' ? (
                              <div className="p-3.5 bg-purple-50 border border-purple-100 rounded-xl">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-xs font-bold text-purple-700">雙人出席成員</span>
                                  <span className="text-[10px] font-bold text-purple-500 bg-purple-100 px-2 py-0.5 rounded-md">固定扣 1 堂</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {dualPartners.map(partner => (
                                    <div key={partner.id} className="flex items-center gap-1.5 bg-white border border-purple-200 rounded-lg px-2.5 py-1.5">
                                      <RiUser3Line className="w-3.5 h-3.5 text-purple-500" />
                                      <span className="text-xs font-bold text-purple-900">{partner.name}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (selectedContract.contractType === 'group' || selectedContract.groupMemberQuotas) ? (
                              <div className="p-3.5 bg-emerald-50 border border-emerald-100 rounded-xl space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-emerald-700">勾選實際出席學員</span>
                                  <span className="text-[10px] font-medium text-emerald-600">{attendingCustomerIds.length} 位出席</span>
                                </div>
                                <div className="space-y-1.5">
                                  {groupMembers.map(member => {
                                    const isAttending = attendingCustomerIds.includes(member.id)
                                    return (
                                      <label
                                        key={member.id}
                                        className={cn(
                                          "flex items-center gap-2.5 px-3 py-2.5 rounded-lg cursor-pointer transition-all",
                                          isAttending
                                            ? "bg-emerald-600 text-white"
                                            : "bg-white border border-emerald-100 text-stone-600 hover:border-emerald-200"
                                        )}
                                      >
                                        <input type="checkbox" checked={isAttending} onChange={(e) => {
                                          if (e.target.checked) setAttendingCustomerIds([...attendingCustomerIds, member.id])
                                          else setAttendingCustomerIds(attendingCustomerIds.filter(id => id !== member.id))
                                        }} className="sr-only" />
                                        <div className={cn("w-4 h-4 rounded border-2 flex items-center justify-center shrink-0", isAttending ? "bg-white border-white" : "border-stone-300")}>
                                          {isAttending && <RiCheckLine className="w-2.5 h-2.5 text-emerald-600" />}
                                        </div>
                                        <span className="text-sm font-semibold">{member.name}</span>
                                      </label>
                                    )
                                  })}
                                </div>
                              </div>
                            ) : selectedContract.contractType === 'shared' ? (
                              <div className="flex items-center gap-2.5 p-3.5 bg-amber-50 border border-amber-100 rounded-xl">
                                <RiUserLine className="w-4 h-4 text-amber-600 shrink-0" />
                                <div>
                                  <p className="text-xs font-bold text-amber-900">共享合約 · 一對一獨立銷課</p>
                                  <p className="text-[10px] text-amber-600 mt-0.5">僅對 {selectedCustomer?.name} 進行銷課</p>
                                </div>
                              </div>
                            ) : null}
                          </>
                        )}

                        {/* Trainer */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-stone-500 uppercase tracking-widest block">授課教練</Label>
                          {currentTrainerId ? (
                            <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl">
                              <div className="w-7 h-7 rounded-lg bg-orange-100 flex items-center justify-center shrink-0">
                                <RiUser3Line className="w-3.5 h-3.5 text-orange-600" />
                              </div>
                              <span className="font-bold text-stone-900 text-sm flex-1">{currentTrainerName}</span>
                              <span className="text-[10px] text-stone-400 flex items-center gap-0.5">
                                <RiLockLine className="w-3 h-3" />登入教練
                              </span>
                            </div>
                          ) : trainersLoading ? (
                            <div className="text-xs text-stone-400 animate-pulse p-3">載入教練中...</div>
                          ) : (
                            <select
                              value={selectedTrainerId}
                              onChange={(e) => setSelectedTrainerId(e.target.value)}
                              className="w-full bg-white border border-stone-200 text-stone-900 px-3.5 py-2.5 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-300/40 cursor-pointer font-medium"
                            >
                              <option value="">— 請選擇教練 —</option>
                              {trainers.map((t) => (
                                <option key={t.id} value={t.id}>{t.name}</option>
                              ))}
                            </select>
                          )}
                          {isSubstituteTeaching && (
                            <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center gap-2">
                              <RiInformationLine className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                              <span>與合約原教練（{contractPrimaryTrainer?.name || '—'}）不同，將建立為「代課紀錄」。</span>
                            </div>
                          )}
                        </div>

                        {/* Date & Sessions */}
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label className="text-xs font-bold text-stone-500 uppercase tracking-widest block">上課日期</Label>
                            <Input
                              type="date"
                              value={sessionDate}
                              onChange={(e) => setSessionDate(e.target.value)}
                              className="h-10 bg-white border-stone-200 rounded-xl text-sm"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-xs font-bold text-stone-500 uppercase tracking-widest block">
                              {selectedContract?.contractType === 'group' ? '每人堂數' : '扣堂數'}
                            </Label>
                            <div className="relative">
                              {selectedContract?.contractType === 'dual' ? (
                                <Input type="number" value={1} disabled
                                  className="h-10 bg-stone-50 border-stone-200 rounded-xl text-stone-500 font-bold cursor-not-allowed pr-10" />
                              ) : (
                                <Input type="number" min="1"
                                  max={selectedContract ? selectedContract.remainingSessions : 100}
                                  value={sessionAmount}
                                  onChange={(e) => setSessionAmount(Math.max(1, parseInt(e.target.value) || 1))}
                                  className="h-10 bg-white border-stone-200 rounded-xl text-sm font-bold pr-10" />
                              )}
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400 pointer-events-none">
                                {selectedContract?.contractType === 'dual' ? '固定' : selectedContract?.contractType === 'group' ? '/人' : '堂'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Notes */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-stone-500 uppercase tracking-widest block">課程備註</Label>
                          <Textarea
                            placeholder="課程筆記、學員狀況... (選填)"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className="bg-white border-stone-200 rounded-xl min-h-[80px] text-sm resize-none"
                          />
                        </div>

                        {/* Cross-trainer warning */}
                        {crossTrainerWarning && (
                          <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
                            <RiAlertLine className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                            <span>
                              跨教練代課提示：此合約專屬教練為 <strong>{crossTrainerWarning.assignedName}</strong>，目前授課教練為 <strong>{crossTrainerWarning.selectedName}</strong>。
                            </span>
                          </div>
                        )}

                        {/* Duplicate same-day warning */}
                        {duplicateSameDayRecords.length > 0 && (
                          <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl p-3.5 space-y-2">
                            <div className="flex items-start gap-2">
                              <RiAlertLine className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                              <div className="space-y-1">
                                <p className="font-bold text-red-900">
                                  偵測到同日重複銷課（共 {duplicateSameDayRecords.length} 筆既有紀錄）
                                </p>
                                {duplicateSameDayRecords.map((dup) => {
                                  const dupTrainerName =
                                    trainers.find((t) => t.id === dup.trainerId)?.name || dup.trainerName || '未知教練'
                                  return (
                                    <p key={dup.id} className="text-[11px] text-red-700">
                                      • 已有紀錄：授課教練 <strong>{dupTrainerName}</strong>（已扣 {dup.sessionAmount} 堂）
                                    </p>
                                  )
                                })}
                              </div>
                            </div>
                            <label className="flex items-center gap-2 pt-1.5 border-t border-red-200/70 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={confirmDuplicateOverride}
                                onChange={(e) => setConfirmDuplicateOverride(e.target.checked)}
                                className="rounded border-red-300 text-red-600 focus:ring-red-500"
                              />
                              <span className="font-bold text-red-900">我已確認此為當日加課，並非重複銷課</span>
                            </label>
                          </div>
                        )}

                        {/* Error */}
                        {submitError && (
                          <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2">
                            <RiAlertLine className="h-4 w-4 shrink-0 mt-0.5" />
                            <span>{submitError}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer — only on step 2 */}
              {step === 2 && (
                <div className="px-6 py-4 border-t border-stone-100 bg-stone-50/50 shrink-0 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="h-10 px-5 border border-stone-200 rounded-xl text-sm font-semibold text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={
                      submitting ||
                      !selectedContractId ||
                      !selectedTrainerId ||
                      (duplicateSameDayRecords.length > 0 && !confirmDuplicateOverride)
                    }
                    className="h-10 px-8 bg-orange-500 hover:bg-orange-600 disabled:bg-stone-200 disabled:text-stone-400 text-white font-bold rounded-xl text-sm transition-all flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <><RiLoader4Line className="h-4 w-4 animate-spin" />儲存中...</>
                    ) : (
                      <><RiCheckLine className="h-4 w-4" />確認銷課</>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ═══ Record Detail Side Panel ═══ */}
      {selectedRecord && (() => {
        const r = selectedRecord
        const trainerName = trainers.find(t => t.id === r.trainerId)?.name || '—'
        const attendingNames = r.attendingCustomerNames && r.attendingCustomerNames.length > 0
          ? r.attendingCustomerNames.join('、')
          : r.customerName
        const isSubstituteRecord = r.contractTrainerId && r.contractTrainerId !== r.trainerId
        const contractTrainerName = r.contractTrainerId
          ? trainers.find(t => t.id === r.contractTrainerId)?.name
          : null
        const contract = venueContracts.find(c => c.id === r.contractId)
        const isGroup = contract ? (contract.contractType === 'group' || !!contract.groupMemberQuotas) : false
        const isShared = contract ? (contract.contractType === 'shared' || (Array.isArray(contract.customerIds) && contract.customerIds.length >= 3 && contract.contractType !== 'group')) : false
        const isDual = contract ? (!isGroup && !isShared && (contract.contractType === 'dual' || (!!contract.sharedWithCustomerId && contract.contractType !== 'shared'))) : false

        return (
          <div
            ref={panelRef}
            style={{
              transform: isPanelVisible ? 'translateX(0)' : 'translateX(100%)',
              opacity: isPanelVisible ? 1 : 0,
              transition: 'transform 0.3s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.25s ease',
            }}
            className="fixed top-0 right-0 h-full w-[360px] bg-white border-l border-stone-200 shadow-2xl z-50 flex flex-col"
          >
            <div className="px-5 py-5 border-b border-stone-100 bg-stone-50/60 flex items-start justify-between gap-3 shrink-0">
              <div>
                <p className="text-[10px] font-black text-stone-400 uppercase tracking-widest mb-1">銷課紀錄細項</p>
                <h3 className="text-lg font-black text-stone-900 leading-tight">{attendingNames}</h3>
                {isSubstituteRecord && (
                  <span className="inline-flex items-center mt-1.5 text-[10px] font-bold text-amber-700 bg-amber-100 border border-amber-200 rounded-full px-2 py-0.5">
                    代課紀錄
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleClosePanel}
                className="w-8 h-8 rounded-lg bg-stone-100 hover:bg-stone-200 flex items-center justify-center transition-colors shrink-0"
              >
                <RiCloseLine className="h-4 w-4 text-stone-500" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="bg-orange-50 border border-orange-100 rounded-2xl p-5 text-center">
                <p className="text-[10px] font-black text-orange-400 uppercase tracking-widest mb-2">扣堂數</p>
                <p className="text-5xl font-black text-orange-500 tabular-nums leading-none">-{r.sessionAmount}</p>
                <p className="text-xs text-orange-300 font-bold mt-2">堂</p>
              </div>

              <div className="bg-stone-50 rounded-2xl border border-stone-100 divide-y divide-stone-100 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3.5">
                  <span className="text-xs font-bold text-stone-400">上課日期</span>
                  <span className="text-sm font-bold text-stone-800">{r.sessionDate ? format(r.sessionDate.toDate ? r.sessionDate.toDate() : new Date(r.sessionDate), 'yyyy/MM/dd') : '—'}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3.5">
                  <span className="text-xs font-bold text-stone-400">授課教練</span>
                  <span className="text-sm font-bold text-stone-800">{trainerName}</span>
                </div>
                {isSubstituteRecord && contractTrainerName && (
                  <div className="flex items-center justify-between px-4 py-3.5">
                    <span className="text-xs font-bold text-stone-400">原合約教練</span>
                    <span className="text-sm font-bold text-amber-700">{contractTrainerName}</span>
                  </div>
                )}
                {contract && (
                  <div className="flex items-center justify-between px-4 py-3.5">
                    <span className="text-xs font-bold text-stone-400">合約類型</span>
                    <span className={cn(
                      "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold",
                      isGroup ? "bg-emerald-100 text-emerald-700" :
                      isShared ? "bg-amber-100 text-amber-700" :
                      isDual ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"
                    )}>
                      {isGroup ? '團體合約' : isShared ? '共享合約' : isDual ? '雙人合約' : '單人合約'}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] font-black text-stone-400 uppercase tracking-widest">課程備註</p>
                  {!isEditingNotes ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingNotes(true)
                        setEditingNotesText(r.notes || '')
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:text-orange-700 hover:bg-orange-50 px-2 py-0.5 rounded transition-colors"
                    >
                      <RiEditLine className="w-3.5 h-3.5" />
                      編輯
                    </button>
                  ) : (
                    <span className="text-[11px] font-bold text-orange-600">編輯中</span>
                  )}
                </div>

                {!isEditingNotes ? (
                  <div
                    onClick={() => {
                      setIsEditingNotes(true)
                      setEditingNotesText(r.notes || '')
                    }}
                    className="bg-stone-50 hover:bg-stone-100/70 cursor-pointer rounded-xl border border-stone-100 px-4 py-3 transition-colors group"
                    title="點擊編輯課程備註"
                  >
                    <p className={cn("text-sm leading-relaxed whitespace-pre-wrap", r.notes ? "text-stone-700 font-medium" : "text-stone-400 italic")}>
                      {r.notes || '無課程備註（點擊新增）'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Textarea
                      value={editingNotesText}
                      onChange={(e) => setEditingNotesText(e.target.value)}
                      placeholder="輸入課程備註內容..."
                      rows={4}
                      className="text-sm bg-white border-orange-200 focus:border-orange-500 focus:ring-orange-500 rounded-xl resize-none"
                      autoFocus
                    />
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isSavingNotes}
                        onClick={() => {
                          setIsEditingNotes(false)
                          setEditingNotesText(r.notes || '')
                        }}
                        className="text-xs text-stone-500 hover:text-stone-700 h-8 px-3"
                      >
                        取消
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isSavingNotes}
                        onClick={handleSaveNotes}
                        className="text-xs bg-orange-600 hover:bg-orange-700 text-white font-bold h-8 px-3.5 rounded-lg shadow-xs"
                      >
                        {isSavingNotes ? (
                          <>
                            <RiLoader4Line className="w-3.5 h-3.5 animate-spin mr-1" />
                            儲存中...
                          </>
                        ) : (
                          '儲存備註'
                        )}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {r.attendingCustomerNames && r.attendingCustomerNames.length > 1 && (
                <div>
                  <p className="text-[10px] font-black text-stone-400 uppercase tracking-widest mb-2">出席學員</p>
                  <div className="flex flex-wrap gap-2">
                    {r.attendingCustomerNames.map((name, i) => (
                      <span key={i} className="inline-flex items-center gap-1.5 bg-stone-100 text-stone-700 font-bold text-xs px-3 py-1.5 rounded-full">
                        <RiUserLine className="h-3 w-3" />{name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {selectedRecord && (
        <div
          onClick={handleClosePanel}
          style={{ opacity: isPanelVisible ? 1 : 0, transition: 'opacity 0.3s ease', pointerEvents: isPanelVisible ? 'auto' : 'none' }}
          className="fixed inset-0 bg-black/20 z-40"
        />
      )}
    </div>
  )
}
