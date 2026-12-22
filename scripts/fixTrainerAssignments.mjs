import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

const APPLY = process.argv.includes('--apply')

initializeApp({
  credential: applicationDefault(),
  projectId: 'r27-app-7c5bc',
})

const db = getFirestore()

// 教練確認的明確覆寫清單（依 contractNo + centerId + studentName）
const EXPLICIT_OVERRIDES = [
  { contractNo: '115081104', centerId: 'hongshulin_branch', studentName: '王學仁', trainerName: '金羽' },
  { contractNo: '115080418', centerId: 'hongshulin_branch', studentName: '蔡明快', trainerName: '郭沛霖' },
  { contractNo: '115080311', centerId: 'hongshulin_branch', studentName: '吳易璨', trainerName: '簡辰晏' },
]

function getMemberIds(con) {
  const s = new Set()
  if (Array.isArray(con.customerIds)) con.customerIds.forEach((id) => id && s.add(id))
  if (con.customerId) s.add(con.customerId)
  if (con.primaryCustomerId) s.add(con.primaryCustomerId)
  if (con.sharedWithCustomerId) s.add(con.sharedWithCustomerId)
  if (con.partnerId) s.add(con.partnerId)
  if (con.groupMemberQuotas) Object.keys(con.groupMemberQuotas).forEach((id) => id && s.add(id))
  return Array.from(s)
}

async function main() {
  console.log(APPLY ? '=== MODE: APPLY (WILL WRITE TO FIRESTORE) ===' : '=== MODE: DRY-RUN (READ ONLY) ===')

  const [trainersSnap, customersSnap, contractsSnap] = await Promise.all([
    db.collection('trainers').get(),
    db.collection('customers').get(),
    db.collection('contracts').get(),
  ])

  const trainerById = new Map()
  const trainerIdByCenterAndName = new Map()
  trainersSnap.docs.forEach((d) => {
    const data = d.data()
    trainerById.set(d.id, data.name || d.id)
    trainerIdByCenterAndName.set(`${data.centerId}::${data.name}`, d.id)
  })
  const tName = (id) => (id ? trainerById.get(id) || id : 'null')

  const customerById = new Map()
  customersSnap.docs.forEach((d) => customerById.set(d.id, { id: d.id, ...d.data() }))
  const cName = (id) => customerById.get(id)?.name || id

  const contractUpdates = []
  const customerUpdates = []

  // Step 1: Process explicit overrides + single/dual consistency + backfill studentTrainers
  for (const doc of contractsSnap.docs) {
    const con = doc.data()
    const conId = doc.id
    const contractNo = con.contractNo || conId
    const memberIds = getMemberIds(con)
    const primaryId = con.primaryCustomerId || con.customerId
    const existingST = con.studentTrainers ? { ...con.studentTrainers } : {}
    const nextST = { ...existingST }

    const patch = {}
    const reasons = []

    // Apply explicit overrides for this contract
    for (const ov of EXPLICIT_OVERRIDES) {
      if (contractNo !== ov.contractNo || con.centerId !== ov.centerId) continue
      const targetTrainerId = trainerIdByCenterAndName.get(`${ov.centerId}::${ov.trainerName}`)
      if (!targetTrainerId) {
        throw new Error(`找不到教練: ${ov.centerId} / ${ov.trainerName}`)
      }
      const targetCustomerId = memberIds.find((mId) => cName(mId) === ov.studentName)
      if (!targetCustomerId) {
        throw new Error(`合約 ${contractNo} 找不到學員: ${ov.studentName}`)
      }

      if (nextST[targetCustomerId] !== targetTrainerId) {
        reasons.push(`覆寫 studentTrainers[${ov.studentName}]: ${tName(nextST[targetCustomerId])} → ${ov.trainerName}`)
        nextST[targetCustomerId] = targetTrainerId
      }

      const cust = customerById.get(targetCustomerId)
      if (cust && cust.trainerId !== targetTrainerId) {
        customerUpdates.push({
          id: targetCustomerId,
          name: cust.name,
          reason: `依教練名單與合約 ${contractNo}: ${tName(cust.trainerId)} → ${ov.trainerName}`,
          patch: { trainerId: targetTrainerId },
        })
      }
    }

    // Backfill missing studentTrainers entries
    let backfilledCount = 0
    for (const mId of memberIds) {
      if (!nextST[mId]) {
        const isDualPartner = con.contractType === 'dual' && mId !== primaryId && con.secondaryTrainerId
        const fallbackTrainer = isDualPartner ? con.secondaryTrainerId : con.trainerId
        if (fallbackTrainer) {
          nextST[mId] = fallbackTrainer
          backfilledCount++
        }
      }
    }
    if (backfilledCount > 0) {
      reasons.push(`補齊 studentTrainers (${backfilledCount} 位學員)`)
    }

    // Enforce contract invariants
    if (con.contractType === 'single') {
      const targetPrimary = nextST[primaryId] || con.trainerId
      if (targetPrimary && con.trainerId !== targetPrimary) {
        patch.trainerId = targetPrimary
        reasons.push(`單人合約同步 trainerId: ${tName(con.trainerId)} → ${tName(targetPrimary)}`)
      }
      if (con.secondaryTrainerId !== null && con.secondaryTrainerId !== undefined) {
        patch.secondaryTrainerId = null
        reasons.push(`單人合約清空 secondaryTrainerId: ${tName(con.secondaryTrainerId)} → null`)
      }
    } else if (con.contractType === 'dual') {
      const partnerId = memberIds.find((mId) => mId !== primaryId)
      if (partnerId && nextST[partnerId] && con.secondaryTrainerId && con.secondaryTrainerId !== nextST[partnerId]) {
        patch.secondaryTrainerId = nextST[partnerId]
        reasons.push(`雙人合約對齊 secondaryTrainerId: ${tName(con.secondaryTrainerId)} → ${tName(nextST[partnerId])}`)
      }
    }

    // Check if studentTrainers changed
    const stChanged = JSON.stringify(existingST) !== JSON.stringify(nextST)
    if (stChanged) {
      patch.studentTrainers = nextST
    }

    if (Object.keys(patch).length > 0) {
      contractUpdates.push({
        id: conId,
        contractNo,
        status: con.status,
        contractType: con.contractType,
        centerId: con.centerId,
        reasons,
        patch,
      })
    }
  }

  console.log(`\n--- 學員個人檔案待更新 (${customerUpdates.length} 位) ---`)
  for (const u of customerUpdates) {
    console.log(`- ${u.name} (${u.id}): ${u.reason}`)
  }

  const overrideOrFixContracts = contractUpdates.filter((u) =>
    u.reasons.some((r) => !r.startsWith('補齊 studentTrainers'))
  )
  const backfillOnlyContracts = contractUpdates.filter((u) =>
    u.reasons.every((r) => r.startsWith('補齊 studentTrainers'))
  )

  console.log(`\n--- 合約待修正（覆寫/同步/清空 secondaryTrainerId，共 ${overrideOrFixContracts.length} 筆） ---`)
  for (const u of overrideOrFixContracts) {
    console.log(`- [${u.status}] ${u.contractNo} (${u.contractType}, ${u.centerId}): ${u.reasons.join(' | ')}`)
  }

  console.log(`\n--- 合約僅補齊 studentTrainers（共 ${backfillOnlyContracts.length} 筆） ---`)

  if (!APPLY) {
    console.log('\n[DRY-RUN] 未寫入任何資料。若確認無誤，請執行: node scripts/fixTrainerAssignments.mjs --apply')
    return
  }

  // Commit in batches of 400
  const allOps = [
    ...customerUpdates.map((u) => ({ ref: db.collection('customers').doc(u.id), patch: u.patch })),
    ...contractUpdates.map((u) => ({ ref: db.collection('contracts').doc(u.id), patch: u.patch })),
  ]

  let committed = 0
  for (let i = 0; i < allOps.length; i += 400) {
    const batch = db.batch()
    const chunk = allOps.slice(i, i + 400)
    for (const op of chunk) {
      batch.update(op.ref, { ...op.patch, updatedAt: FieldValue.serverTimestamp() })
    }
    await batch.commit()
    committed += chunk.length
  }

  console.log(`\n[APPLIED] 成功更新 ${committed} 筆文件（學員 ${customerUpdates.length} 位 + 合約 ${contractUpdates.length} 筆）。`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
