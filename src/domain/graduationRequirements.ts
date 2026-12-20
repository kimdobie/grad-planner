export type CatalogCourse = {
  id: string
  name: string
  lengthTrimesters: 1 | 2 | 3
  subjectArea?: string
  elective?: boolean
  required?: boolean
}

export type PlannedSelection = { instanceId: string; courseId: string }
export type CustomCourse = { id: string; name: string; credits: number; requirementTargetId: string; catalogCourseId?: string; notes?: string }
export type CourseworkRecord = {
  instanceId: string
  kind: 'middle-school' | 'off-year'
  name: string
  credits: number
  timing: string
  status: 'completed' | 'planned' | 'in-progress'
  requirementTargetId?: string
  approvalStatus: 'unverified' | 'submitted' | 'approved' | 'rejected'
  institution?: string
  deliveryType: 'school' | 'online' | 'pseo' | 'college' | 'other'
  notes?: string
}
export type RequirementStatus = 'planned' | 'incomplete' | 'needs-review'

export type CourseGroup = { id: string; label: string; oneOfCourseIds: string[]; courseNameContains?: string[]; courseNameExcludes?: string[]; requiredCredits?: number }
export type GraduationCategory = {
  id: string
  name: string
  requiredCredits: number
  subjectAreas?: string[]
  courseIds?: string[]
  electivePool?: boolean
  artsCourseMinimum?: number
  requiredCourseGroups?: CourseGroup[]
}

export type CategoryResult = {
  id: string
  name: string
  requiredCredits: number
  completedCredits: number
  plannedCredits: number
  remainingCredits: number
  status: RequirementStatus
  countedCourses: Array<{ instanceId: string; courseId: string; courseName: string; credits: number; status: 'completed' | 'planned' | 'in-progress'; requirementGroupId?: string }>
  missingCourseGroups: string[]
  warnings: string[]
}

export type GraduationEvaluation = {
  requiredTotalCredits: number
  completedCreditsTotal: number
  projectedCreditsTotal: number
  uniquePlannedCredits: number
  remainingTotalCredits: number
  categories: CategoryResult[]
  warnings: string[]
}

// Course mappings are sourced from docs/Requirements.md, the 2027–28 course
// catalog, and docs/art-requirement-courses.md. Unknown equivalencies stay out.
export const graduationRequirements: GraduationCategory[] = [
  {
    id: 'english', name: 'English Language Arts', requiredCredits: 4,
    courseIds: ['73488+73489', '73485+73486', '73478+73479'],
    subjectAreas: ['English Language Arts'],
    requiredCourseGroups: [
      { id: 'english-9', label: 'English 9', oneOfCourseIds: ['73911 + 73912', '73971 + 73972'] },
      { id: 'english-10', label: 'English 10', oneOfCourseIds: ['73021 + 73022', '73071 + 73072'] },
      { id: 'english-11-choice', label: 'English 11 choice', oneOfCourseIds: ['73003 + 73004', '73481 + 73482'], requiredCredits: 1 },
      { id: 'english-12-choice', label: 'English 12 choice', oneOfCourseIds: ['73488+73489', '73485+73486', '73478+73479'], requiredCredits: 1 },
    ],
  },
  {
    id: 'social-studies', name: 'Social Studies', requiredCredits: 4,
    subjectAreas: ['Social Studies'],
    requiredCourseGroups: [
      { id: 'civics-9', label: 'Civics 9', oneOfCourseIds: ['77030', '77040'] },
      { id: 'geography-9', label: 'Geography 9', oneOfCourseIds: ['77930', '77940 + 77941'] },
      { id: 'us-history-10', label: 'U.S. History 10', oneOfCourseIds: ['77011 + 77012', '77391 + 77392'] },
      { id: 'world-history-11', label: 'World History 11', oneOfCourseIds: ['77141 + 77142', '77383 + 77384'] },
      { id: 'government-12', label: 'U.S. Government and Politics 12', oneOfCourseIds: ['77220', '77388'] },
    ],
  },
  {
    id: 'mathematics', name: 'Mathematics', requiredCredits: 3,
    subjectAreas: ['Mathematics'],
    requiredCourseGroups: [
      { id: 'intermediate-algebra', label: 'HS Intermediate Algebra', oneOfCourseIds: ['74001+74002'] },
      { id: 'geometry', label: 'HS Geometry', oneOfCourseIds: ['74011+74012+74013', '74021+74022+74023'] },
      { id: 'algebra-2', label: 'HS Algebra II', oneOfCourseIds: ['74031+74032', '74041+74042'] },
    ],
  },
  {
    id: 'science', name: 'Science', requiredCredits: 3,
    subjectAreas: ['Science'],
    requiredCourseGroups: [
      { id: 'earth-science', label: 'Earth Science', oneOfCourseIds: ['75309 + 75310', '75307 + 75308'], courseNameContains: ['Earth Science'], requiredCredits: 1 },
      { id: 'chemistry', label: 'Chemistry', oneOfCourseIds: ['75475 + 75476', '75481 + 75482'], courseNameContains: ['Chemistry'], courseNameExcludes: ['Chemistry II'], requiredCredits: 1 },
      { id: 'biology', label: 'Biology', oneOfCourseIds: ['75351 + 75352', '75371 + 75372'], courseNameContains: ['Biology'], courseNameExcludes: ['Biology II'], requiredCredits: 1 },
    ],
  },
  {
    id: 'physical-education', name: 'Physical Education', requiredCredits: 1,
    subjectAreas: ['Physical Education'],
    requiredCourseGroups: [
      { id: 'pe-1', label: 'Physical Education I', oneOfCourseIds: ['71910'] },
      { id: 'pe-2', label: 'Physical Education II', oneOfCourseIds: ['71700'] },
    ],
  },
  {
    id: 'arts', name: 'Arts Choice', requiredCredits: 1,
    courseIds: [
      '71330', '71340', '71373', '71367', '71369', '71366', '71368', '71420', '71430', '71371', '71341', '71342',
      '71440', '71450', '71372', '71460', '71470', '71374', '71635 + 71636 + 71637', '70386', '75507', '73510', '73520',
      '78430', '71649', '71611 + 71612 + 71613', '71641 + 71642 + 71643', '71671 + 71672 + 71673', '71699', '71590',
      '71551 + 71552 + 71553', '71561 + 71562 + 71563', '71571 + 71572 + 71573', '71638 + 71639 + 71640', '71630',
      '71659', '71650', '71631 + 71632 + 71633', '71651 + 71652 + 71653', '71661 + 71662 + 71663', '71609',
      '71591 + 71592', '71605 + 71606', '71595 + 71596', '71601 + 71602', '75012', '76112', '76113', '76114', '76115',
      '70649', '76541', '76542', '76528+76529', '75000', '76543', '76510', '76530', '76531', '76119',
    ],
    artsCourseMinimum: 2,
  },
  { id: 'health', name: 'Health', requiredCredits: 0.5, courseIds: ['71520'] },
  { id: 'personal-finance', name: 'Personal Finance', requiredCredits: 0.5, courseIds: ['70350'] },
  { id: 'electives', name: 'General Electives', requiredCredits: 10, electivePool: true },
]

const requiredTotalCredits = graduationRequirements.reduce((sum, category) => sum + category.requiredCredits, 0)
const normalizeId = (value: string) => value.replaceAll(' ', '')

export function evaluateGraduationRequirements(
  catalog: CatalogCourse[],
  yearSelections: Record<number, PlannedSelection[]>,
  additionalCoursework: CourseworkRecord[] = [],
): GraduationEvaluation {
  const courseById = new Map(catalog.map((course) => [course.id, course]))
  const categoryByCourseId = new Map<string, string>()
  const groupByCourseId = new Map<string, CourseGroup>()
  const groupById = new Map<string, CourseGroup>()
  const categoryByGroupId = new Map<string, string>()
  for (const category of graduationRequirements) {
    for (const id of category.courseIds ?? []) categoryByCourseId.set(normalizeId(id), category.id)
    for (const group of category.requiredCourseGroups ?? []) {
      groupById.set(group.id, group)
      categoryByGroupId.set(group.id, category.id)
      for (const id of group.oneOfCourseIds) {
        categoryByCourseId.set(normalizeId(id), category.id)
        groupByCourseId.set(normalizeId(id), group)
      }
      for (const course of catalog) {
        const name = course.name.toLowerCase()
        if (group.courseNameContains?.some((keyword) => name.includes(keyword.toLowerCase())) && !group.courseNameExcludes?.some((keyword) => name.includes(keyword.toLowerCase()))) {
          categoryByCourseId.set(normalizeId(course.id), category.id)
          groupByCourseId.set(normalizeId(course.id), group)
        }
      }
    }
  }

  const flat = Object.entries(yearSelections)
    .flatMap(([grade, selections]) => selections.map((selection) => ({ ...selection, grade: Number(grade) })))
    .sort((a, b) => a.grade - b.grade)
  const seenCourseIds = new Set<string>()
  const seenInstanceIds = new Set<string>()
  const allocations = new Map<string, CategoryResult['countedCourses']>(graduationRequirements.map((category) => [category.id, []]))
  const repeatedWarnings: string[] = []
  const planWarnings: string[] = []
  const seenCustomCourseNames = new Set<string>()

  for (const selection of flat) {
    if (seenInstanceIds.has(selection.instanceId)) {
      planWarnings.push(`Duplicate planned-course instance ID ${selection.instanceId} was ignored.`)
      continue
    }
    seenInstanceIds.add(selection.instanceId)
    const course = courseById.get(selection.courseId)
    if (!course) {
      planWarnings.push(`Course ${selection.courseId} is not in the supplied catalog and was not counted.`)
      continue
    }
    const normalizedId = normalizeId(course.id)
    if (seenCourseIds.has(normalizedId)) {
      repeatedWarnings.push(`${course.name} is selected more than once. Repeated credit treatment is not defined, so only the first selection is counted.`)
      continue
    }
    seenCourseIds.add(normalizedId)
    const credits = course.lengthTrimesters * 0.5
    let categoryId = categoryByCourseId.get(normalizedId)
    if (!categoryId && course.subjectArea?.includes('/')) {
      planWarnings.push(`${course.name} lists multiple subject areas; its credit needs counselor review and was not allocated.`)
      continue
    }
    if (!categoryId && course.subjectArea === 'Science') categoryId = 'electives'
    if (!categoryId && course.elective) categoryId = 'electives'
    if (!categoryId && course.subjectArea) {
      categoryId = graduationRequirements.find((category) => category.subjectAreas?.includes(course.subjectArea!))?.id
    }
    if (!categoryId) {
      planWarnings.push(`${course.name} could not be matched to a supplied graduation requirement and was not allocated.`)
      continue
    }
    allocations.get(categoryId)?.push({ instanceId: selection.instanceId, courseId: course.id, courseName: course.name, credits, status: 'planned' })
  }

  for (const record of additionalCoursework) {
    if (record.approvalStatus !== 'approved') {
      planWarnings.push(`${record.name} (${record.timing}) is saved but not counted because its approval status is ${record.approvalStatus}.`)
      continue
    }
    if (!record.requirementTargetId) {
      planWarnings.push(`${record.name} (${record.timing}) is marked approved but has no requirement match, so it was not counted.`)
      continue
    }
    const customNameKey = record.name.trim().toLowerCase().replace(/\s+/g, ' ')
    if (seenCustomCourseNames.has(customNameKey)) {
      repeatedWarnings.push(`${record.name} is recorded more than once as custom coursework. Repeated credit treatment is not defined, so only the first record is counted.`)
      continue
    }
    seenCustomCourseNames.add(customNameKey)
    const group = groupById.get(record.requirementTargetId)
    const categoryId = group ? categoryByGroupId.get(group.id) : record.requirementTargetId
    if (!categoryId || !allocations.has(categoryId)) {
      planWarnings.push(`${record.name} has an unknown graduation requirement match and was not counted.`)
      continue
    }
    if (categoryId === 'science' && !group?.requiredCredits) {
      planWarnings.push(`${record.name} needs a specific Earth Science, Chemistry, or Biology match; general Science credit is not accepted.`)
      continue
    }
    allocations.get(categoryId)?.push({
      instanceId: record.instanceId,
      courseId: `custom:${record.instanceId}`,
      courseName: record.name,
      credits: record.credits,
      status: record.status,
      ...(group ? { requirementGroupId: group.id } : {}),
    })
  }

  // Each of the three science disciplines has its own 1-credit requirement.
  // Extra credits in a discipline, and unrelated science courses, belong to
  // the elective pool rather than inflating the 3-credit Science requirement.
  const science = allocations.get('science') ?? []
  const scienceByGroup = new Map<string, CategoryResult['countedCourses']>()
  for (const item of science) {
    const group = item.requirementGroupId ? groupById.get(item.requirementGroupId) : groupByCourseId.get(normalizeId(item.courseId))
    if (!group?.requiredCredits) {
      allocations.get('electives')?.push(item)
      continue
    }
    const groupItems = scienceByGroup.get(group.id) ?? []
    const groupCredit = groupItems.reduce((sum, course) => sum + course.credits, 0)
    const allocated = Math.min(item.credits, Math.max(0, group.requiredCredits - groupCredit))
    if (allocated > 0) groupItems.push({ ...item, credits: allocated })
    scienceByGroup.set(group.id, groupItems)
    const extra = item.credits - allocated
    if (extra > 0) allocations.get('electives')?.push({ ...item, credits: extra })
  }
  allocations.set('science', [...scienceByGroup.values()].flat())

  // Keep course and requirement-group matches even when a category's credit
  // allowance is full. Those courses still satisfy their named requirement;
  // only their excess credit moves to the general elective pool.
  const qualifyingSelections = new Map<string, { courseIds: Set<string>; groupIds: Set<string> }>()
  for (const category of graduationRequirements) {
    if (category.id === 'electives') continue
    const courseIds = new Set<string>()
    const groupIds = new Set<string>()
    for (const item of allocations.get(category.id) ?? []) {
      courseIds.add(normalizeId(item.courseId))
      const group = item.requirementGroupId ? groupById.get(item.requirementGroupId) : groupByCourseId.get(normalizeId(item.courseId))
      if (group) groupIds.add(group.id)
    }
    qualifyingSelections.set(category.id, { courseIds, groupIds })
  }

  for (const category of graduationRequirements) {
    if (category.id === 'electives') continue
    const countedCourses: CategoryResult['countedCourses'] = []
    let remaining = category.requiredCredits
    for (const item of allocations.get(category.id) ?? []) {
      const allocated = Math.min(item.credits, remaining)
      if (allocated > 0) countedCourses.push({ ...item, credits: allocated })
      remaining = Math.max(0, remaining - allocated)
      const excess = item.credits - allocated
      if (excess > 0) allocations.get('electives')?.push({ ...item, credits: excess })
    }
    allocations.set(category.id, countedCourses)
  }

  const categories = graduationRequirements.map((category): CategoryResult => {
    const countedCourses = allocations.get(category.id) ?? []
    const completedCredits = countedCourses.filter((course) => course.status === 'completed').reduce((sum, course) => sum + course.credits, 0)
    const plannedCredits = countedCourses.filter((course) => course.status !== 'completed').reduce((sum, course) => sum + course.credits, 0)
    const projectedCategoryCredits = completedCredits + plannedCredits
    const selectedIds = qualifyingSelections.get(category.id)?.courseIds ?? new Set(countedCourses.map((course) => normalizeId(course.courseId)))
    const selectedGroupIds = qualifyingSelections.get(category.id)?.groupIds ?? new Set(countedCourses.flatMap((course) => course.requirementGroupId ? [course.requirementGroupId] : []))
    const missingCourseGroups = (category.requiredCourseGroups ?? [])
      .flatMap((group) => {
        const namedOptions = catalog
          .filter((course) => group.courseNameContains?.some((keyword) => course.name.toLowerCase().includes(keyword.toLowerCase())) && !group.courseNameExcludes?.some((keyword) => course.name.toLowerCase().includes(keyword.toLowerCase())))
          .map((course) => course.id)
        const groupCourseIds = [...group.oneOfCourseIds, ...namedOptions].map(normalizeId)
        if (group.requiredCredits) {
          const plannedGroupCredits = countedCourses.filter((course) => course.requirementGroupId === group.id || groupCourseIds.includes(normalizeId(course.courseId))).reduce((sum, course) => sum + course.credits, 0)
          const remaining = Math.max(0, Math.round((group.requiredCredits - plannedGroupCredits) * 100) / 100)
          return remaining > 0 ? [`${group.label} (${remaining.toFixed(1)} credit${remaining === 1 ? '' : 's'} needed)`] : []
        }
        return selectedGroupIds.has(group.id) || groupCourseIds.some((id) => selectedIds.has(id)) ? [] : [group.label]
      })
    const artCourseCount = category.artsCourseMinimum
      ? (qualifyingSelections.get(category.id)?.courseIds.size ?? new Set(countedCourses.map((course) => normalizeId(course.courseId))).size)
      : undefined
    const warnings = category.id === 'arts' && artCourseCount !== undefined && artCourseCount < category.artsCourseMinimum!
      ? [`Choose at least ${category.artsCourseMinimum} different qualifying Arts courses.`]
      : []
    const remainingCredits = Math.max(0, Math.round((category.requiredCredits - projectedCategoryCredits) * 100) / 100)
    const met = remainingCredits === 0 && missingCourseGroups.length === 0 && (artCourseCount === undefined || artCourseCount >= category.artsCourseMinimum!)
    return {
      id: category.id,
      name: category.name,
      requiredCredits: category.requiredCredits,
      completedCredits,
      plannedCredits,
      remainingCredits,
      status: met ? 'planned' : 'incomplete',
      countedCourses,
      missingCourseGroups,
      warnings,
    }
  })

  const allCountedCourses = [...allocations.values()].flat()
  const completedCreditsTotal = allCountedCourses.filter((course) => course.status === 'completed').reduce((sum, course) => sum + course.credits, 0)
  const uniquePlannedCredits = allCountedCourses.filter((course) => course.status !== 'completed').reduce((sum, course) => sum + course.credits, 0)
  const projectedCreditsTotal = completedCreditsTotal + uniquePlannedCredits
  return {
    requiredTotalCredits,
    completedCreditsTotal,
    projectedCreditsTotal,
    uniquePlannedCredits,
    remainingTotalCredits: Math.max(0, Math.round((requiredTotalCredits - projectedCreditsTotal) * 100) / 100),
    categories,
    warnings: [...new Set([...repeatedWarnings, ...planWarnings])],
  }
}
