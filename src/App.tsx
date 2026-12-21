import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Badge, Button, Form, Modal, Nav, ProgressBar } from 'react-bootstrap'
import { DragDropProvider, useDraggable, useDroppable } from '@dnd-kit/react'
import { evaluateGraduationRequirements, graduationRequirements, type CourseworkRecord, type CustomCourse, type GraduationEvaluation } from './domain/graduationRequirements'
import CourseworkManager from './CourseworkManager'
import catalog from '../docs/2027-28_high_school_courses_cphs_only.json'
import quickStartConfig from '../docs/quick-start-requirements.json'
import './App.css'

type Course = { id: string; name: string; description: string; prerequisites: string[]; lengthTrimesters: 1 | 2 | 3; grades?: number[]; subjectArea?: string; honors?: boolean; ib?: boolean; required?: boolean; elective?: boolean }
type Selection = { instanceId: string; courseId?: string; customCourseId?: string }
type Plan = { name: string; years: Record<number, Selection[]>; favorites: string[]; middleSchoolCourses: CourseworkRecord[]; offYearCourses: CourseworkRecord[]; customCourses: CustomCourse[]; quickStartCompleted?: boolean }
type QuickStartSuggestion = { label: string; standard: string[]; advanced?: string[] }
const courses = catalog as Course[]
const courseNumber = (id: string) => {
  const match = id.match(/\d+/)
  return match ? Number(match[0]) : Number.NaN
}
const sortedCourses = [...courses].sort((a, b) => {
  const bySubject = (a.subjectArea ?? 'Other').localeCompare(b.subjectArea ?? 'Other', undefined, { numeric: true, sensitivity: 'base' })
  if (bySubject !== 0) return bySubject
  const aNumber = courseNumber(a.id)
  const bNumber = courseNumber(b.id)
  if (Number.isFinite(aNumber) && Number.isFinite(bNumber) && aNumber !== bNumber) return aNumber - bNumber
  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
})
const gradeList = [9, 10, 11, 12]
const gradeRangeLabel = (grades: number[]) => grades.length === 2 && grades[1] === grades[0] + 1 ? `Grades ${grades[0]}–${grades[1]}` : grades.map((grade) => `Grade ${grade}`).join(', ')
const courseAllowedInGrade = (course: Course, grade: number) => !course.grades || course.grades.includes(grade)
const normalizedId = (id: string) => id.replaceAll(' ', '')
const requirementMatchForCourse = (course: Course) => {
  for (const category of graduationRequirements) {
    for (const group of category.requiredCourseGroups ?? []) {
      const directMatch = group.oneOfCourseIds.some((id) => normalizedId(id) === normalizedId(course.id))
      const nameMatch = group.courseNameContains?.some((term) => course.name.toLowerCase().includes(term.toLowerCase())) && !group.courseNameExcludes?.some((term) => course.name.toLowerCase().includes(term.toLowerCase()))
      if (directMatch || nameMatch) return group.id
    }
    if (category.courseIds?.some((id) => normalizedId(id) === normalizedId(course.id))) return category.id
  }
  return 'electives'
}
const requirementCategoryForTarget = (targetId: string) => graduationRequirements.find((category) => category.id === targetId || category.requiredCourseGroups?.some((group) => group.id === targetId))?.id ?? 'electives'
const requirementCategoryForCourse = (course: Course) => requirementCategoryForTarget(requirementMatchForCourse(course))
const requirementNameForCourse = (course: Course) => graduationRequirements.find((category) => category.id === requirementCategoryForCourse(course))?.name ?? 'Elective'
const defaultPlan: Plan = { name: 'My graduation plan', years: { 9: [], 10: [], 11: [], 12: [] }, favorites: [], middleSchoolCourses: [], offYearCourses: [], customCourses: [], quickStartCompleted: false }
type SavedPlan = { id: string; data: Plan }
type PlanWorkspace = { activePlanId: string; plans: SavedPlan[] }
const normalizePlan = (value: Partial<Plan>): Plan => {
  const normalized: Plan = { ...defaultPlan, ...value, years: { ...defaultPlan.years, ...value.years }, favorites: value.favorites ?? [], middleSchoolCourses: value.middleSchoolCourses ?? [], offYearCourses: value.offYearCourses ?? [], customCourses: (value.customCourses ?? []).map((item) => { const catalogCourse = item.catalogCourseId ? courses.find((course) => course.id === item.catalogCourseId) : undefined; return catalogCourse ? { ...item, requirementTargetId: requirementMatchForCourse(catalogCourse) } : item }) }
  const priorMathCourseIds: Record<string, string> = { 'intermediate-algebra': '74001+74002', geometry: '74011+74012+74013' }
  const migratedRecords = normalized.middleSchoolCourses.filter((record) => record.timing === 'Middle school' && record.status === 'completed' && record.approvalStatus === 'submitted' && !!priorMathCourseIds[record.requirementTargetId ?? ''])
  if (migratedRecords.length === 0) return normalized
  const customCourses = [...normalized.customCourses]
  for (const record of migratedRecords) {
    const courseId = priorMathCourseIds[record.requirementTargetId!]
    const course = courses.find((item) => item.id === courseId)
    if (!course || customCourses.some((item) => item.catalogCourseId === course.id)) continue
    customCourses.push({ id: crypto.randomUUID(), catalogCourseId: course.id, name: course.name, credits: credit(course), requirementTargetId: requirementMatchForCourse(course) })
  }
  return { ...normalized, customCourses, middleSchoolCourses: normalized.middleSchoolCourses.filter((record) => !migratedRecords.includes(record)) }
}
const loadWorkspace = (): PlanWorkspace => {
  try {
    const savedWorkspace = localStorage.getItem('grad-planner-v2')
    if (savedWorkspace) {
      const parsed = JSON.parse(savedWorkspace) as Partial<PlanWorkspace>
      const plans = (parsed.plans ?? []).filter((entry): entry is SavedPlan => !!entry && typeof entry.id === 'string' && !!entry.data && typeof entry.data === 'object').map((entry) => ({ id: entry.id, data: normalizePlan(entry.data) }))
      if (plans.length) return { plans, activePlanId: plans.some((entry) => entry.id === parsed.activePlanId) ? parsed.activePlanId! : plans[0].id }
    }
    const legacy = localStorage.getItem('grad-planner-v1')
    const plan = legacy ? normalizePlan(JSON.parse(legacy) as Partial<Plan>) : defaultPlan
    const id = crypto.randomUUID()
    return { activePlanId: id, plans: [{ id, data: plan }] }
  }
  catch { const id = crypto.randomUUID(); return { activePlanId: id, plans: [{ id, data: defaultPlan }] } }
}
const credit = (course: Course) => course.lengthTrimesters * 0.5

function DropYear({ grade, className, children }: { grade: number; className: string; children: ReactNode }) {
  const { ref, isDropTarget } = useDroppable({ id: `grade-${grade}`, data: { kind: 'grade', grade } })
  return <section ref={ref} className={`${className} ${isDropTarget ? 'drop-target' : ''}`}>{children}</section>
}

function DragHandle({ id, data, label }: { id: string; data: Record<string, string | number>; label: string }) {
  const { ref, handleRef } = useDraggable({ id, data })
  return <button ref={(element) => { ref(element); handleRef(element) }} className="drag-handle" aria-label={label} title="Drag to a grade">⠿</button>
}

function DraggableSelection({ id, data, label, className = '', children }: { id: string; data: Record<string, string | number>; label: string; className?: string; children: ReactNode }) {
  const { ref: dragRef, handleRef, isDragging } = useDraggable({ id, data })
  const { ref: dropRef, isDropTarget } = useDroppable({ id: `drop-${id}`, data: { kind: 'planned-target', instanceId: data.instanceId, grade: data.fromGrade }, collisionPriority: 3 })
  const setRef = (element: HTMLDivElement | null) => { dragRef(element); dropRef(element) }
  return <div ref={setRef} className={`planned-course ${className} ${isDragging ? 'dragging' : ''} ${isDropTarget ? 'planned-drop-target' : ''}`}><button ref={handleRef} className="drag-handle planned-drag-handle" aria-label={label} title="Drag to reorder or move to another grade">⠿</button>{children}</div>
}

function prerequisiteSequenceLength(courseId: string, grade: number, years: Record<number, Selection[]>, visiting = new Set<string>()): { trimesters: number; hasSameYearPrerequisite: boolean } {
  const course = courses.find((entry) => normalizedId(entry.id) === normalizedId(courseId))
  if (!course) return { trimesters: 0, hasSameYearPrerequisite: false }
  if (visiting.has(course.id)) return { trimesters: course.lengthTrimesters, hasSameYearPrerequisite: false }
  const currentLength = course.lengthTrimesters
  if (course.prerequisites.length === 0) return { trimesters: currentLength, hasSameYearPrerequisite: false }
  const hasEarlierPrerequisite = course.prerequisites.some((id) => gradeList.some((earlierGrade) => earlierGrade < grade && (years[earlierGrade] ?? []).some((selection) => selection.courseId && normalizedId(selection.courseId) === normalizedId(id))))
  if (hasEarlierPrerequisite) return { trimesters: currentLength, hasSameYearPrerequisite: false }
  const sameYearPrerequisites = course.prerequisites.filter((id) => (years[grade] ?? []).some((selection) => selection.courseId && normalizedId(selection.courseId) === normalizedId(id)))
  if (sameYearPrerequisites.length === 0) return { trimesters: currentLength, hasSameYearPrerequisite: false }
  const nextVisiting = new Set(visiting).add(course.id)
  const prerequisitePaths = sameYearPrerequisites.map((id) => prerequisiteSequenceLength(id, grade, years, nextVisiting))
  return {
    trimesters: currentLength + Math.min(...prerequisitePaths.map((path) => path.trimesters)),
    hasSameYearPrerequisite: true,
  }
}

function yearFits(grade: number, items: Selection[], customCourses: CustomCourse[], years: Record<number, Selection[]>) {
  if (items.some((item) => {
    const course = item.courseId ? courses.find((entry) => entry.id === item.courseId) : undefined
    return course && !courseAllowedInGrade(course, grade)
  })) return false
  const lengths = items.map((item) => {
    if (item.courseId) return courses.find((c) => c.id === item.courseId)?.lengthTrimesters ?? 1
    return Math.max(1, Math.round((customCourses.find((c) => c.id === item.customCourseId)?.credits ?? 0.5) * 2))
  }).sort((a, b) => b - a)
  const loads = [0, 0, 0]
  const failedStates = new Set<string>()
  const place = (index: number): boolean => {
    if (index === lengths.length) return true
    const state = `${index}:${loads.join(',')}`
    if (failedStates.has(state)) return false
    failedStates.add(state)
    const length = lengths[index]
    const options: number[][] = []
    for (let first = 0; first <= Math.min(5, length); first++) {
      for (let second = 0; second <= Math.min(5, length - first); second++) {
        const third = length - first - second
        if (third >= 0 && third <= 5) options.push([first, second, third])
      }
    }
    for (const trimesterLoads of options) {
      if (trimesterLoads.every((count, trimester) => loads[trimester] + count <= 5)) {
        trimesterLoads.forEach((count, trimester) => { loads[trimester] += count })
        if (place(index + 1)) return true
        trimesterLoads.forEach((count, trimester) => { loads[trimester] -= count })
      }
    }
    return false
  }
  if (!place(0)) return false
  return items.every((item) => {
    if (!item.courseId) return true
    const sequence = prerequisiteSequenceLength(item.courseId, grade, years)
    return !sequence.hasSameYearPrerequisite || sequence.trimesters <= 3
  })
}

function GraduationRequirementsPanel({ evaluation, collapsed, onToggle }: { evaluation: GraduationEvaluation; collapsed: boolean; onToggle: () => void }) {
  if (collapsed) return <aside className="requirements-collapsed"><button className="collapsed-panel-toggle" onClick={onToggle} aria-label="Expand graduation requirements" title="Expand graduation requirements">⌃<span>Requirements</span></button></aside>
  const progress = Math.min(100, evaluation.projectedCreditsTotal / evaluation.requiredTotalCredits * 100)
  return <section className="graduation-requirements">
    <div className="requirements-heading"><div><span className="eyebrow">GRADUATION REQUIREMENTS · 2027–28 GUIDE</span><h3>See what your plan covers</h3><p>Credits are matched to the listed requirements. Confirm course approvals with your school counselor.</p></div><div className="requirements-total"><strong>{evaluation.projectedCreditsTotal.toFixed(1)}<small> / {evaluation.requiredTotalCredits}</small></strong><span>Credits counted toward requirements</span></div><button className="collapse-panel-button" onClick={onToggle} aria-label="Collapse graduation requirements" title="Collapse graduation requirements">›</button></div>
    <div className="requirements-total-progress"><ProgressBar now={progress} /><span>{Math.max(0, evaluation.remainingTotalCredits).toFixed(1)} credits to the minimum</span></div>
    <div className="requirement-grid">{evaluation.categories.map((category) => {
      const projected = category.completedCredits + category.plannedCredits
      return <details className={`requirement-card requirement-${category.id}`} key={category.id}>
        <summary className="requirement-summary"><span className="requirement-name">{category.name}</span>{category.status === 'planned' && <span className="requirement-met-check" role="img" aria-label="Requirement met" title="Requirement met">✓</span>}<strong className="requirement-fraction">{projected.toFixed(1)} <span>/ {category.requiredCredits.toFixed(1)} cr.</span></strong></summary>
        <div className="requirement-details">
          <div className="requirement-credit-row"><strong>{projected.toFixed(1)} <span>/ {category.requiredCredits.toFixed(1)} credits</span></strong></div>
          <ProgressBar now={Math.min(100, projected / category.requiredCredits * 100)} />
          {category.remainingCredits > 0 && <div className="requirement-gaps"><b>Still needed</b><span>{category.remainingCredits.toFixed(1)} credits{category.missingCourseGroups.length ? ` · ${category.missingCourseGroups.join(' · ')}` : ''}</span></div>}
          {category.warnings.map((warning) => <div className="requirement-warning" key={warning}>{warning}</div>)}
          {category.countedCourses.length > 0 && <div className="counted-courses"><strong>{category.countedCourses.length} counted course{category.countedCourses.length === 1 ? '' : 's'}</strong><ul>{category.countedCourses.map((course, index) => <li key={`${course.instanceId}-${category.id}-${index}`}>{course.courseName} <span>{course.credits.toFixed(1)} cr.</span></li>)}</ul></div>}
        </div>
      </details>
    })}</div>
    <div className="requirements-notes"><strong>Planning notes</strong><span>Custom courses count when placed in a grade and matched to a requirement. Earlier coursework counts only when counselor-approved and matched. Repeated catalog courses count once until repeat-credit policy is confirmed.</span></div>
    {evaluation.warnings.length > 0 && <details className="evaluation-warnings"><summary>{evaluation.warnings.length} plan item{evaluation.warnings.length === 1 ? ' needs' : 's need'} review</summary><ul>{evaluation.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></details>}
  </section>
}

function App() {
  const [workspace, setWorkspace] = useState<PlanWorkspace>(loadWorkspace)
  const [planManagerOpen, setPlanManagerOpen] = useState(false)
  const [confirmDeletePlan, setConfirmDeletePlan] = useState(false)
  const [quickStartOpen, setQuickStartOpen] = useState(false)
  const [useAdvancedQuickStart, setUseAdvancedQuickStart] = useState(false)
  const [middleSchoolMathCourses, setMiddleSchoolMathCourses] = useState<string[]>([])
  const [importError, setImportError] = useState('')
  const importInputRef = useRef<HTMLInputElement>(null)
  const plan = workspace.plans.find((entry) => entry.id === workspace.activePlanId)?.data ?? workspace.plans[0].data
  const planHasCoursework = gradeList.some((grade) => (plan.years[grade] ?? []).length > 0) || plan.customCourses.length > 0 || plan.middleSchoolCourses.length > 0 || plan.offYearCourses.length > 0
  const [catalogCollapsed, setCatalogCollapsed] = useState(false)
  const [requirementsCollapsed, setRequirementsCollapsed] = useState(false)
  const [collapsedYears, setCollapsedYears] = useState<number[]>([])
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('All subjects')
  const [shortlistOnly, setShortlistOnly] = useState(false)
  const [requiredCoursesOnly, setRequiredCoursesOnly] = useState(false)
  const [targetGrade, setTargetGrade] = useState<number | 'all'>(9)
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null)
  const [editingCustomCourse, setEditingCustomCourse] = useState<CustomCourse | null>(null)
  const [tab, setTab] = useState<'planner' | 'shortlist'>('planner')
  const [planNameEdit, setPlanNameEdit] = useState(false)
  const printUiState = useRef<{ catalogCollapsed: boolean; requirementsCollapsed: boolean; collapsedYears: number[] } | null>(null)
  useEffect(() => { localStorage.setItem('grad-planner-v2', JSON.stringify(workspace)) }, [workspace])
  useEffect(() => {
    const beforePrint = () => {
      if (printUiState.current) return
      printUiState.current = { catalogCollapsed, requirementsCollapsed, collapsedYears }
      flushSync(() => {
        setCatalogCollapsed(true)
        setRequirementsCollapsed(false)
        setCollapsedYears([])
      })
    }
    const afterPrint = () => {
      const previous = printUiState.current
      if (!previous) return
      printUiState.current = null
      flushSync(() => {
        setCatalogCollapsed(previous.catalogCollapsed)
        setRequirementsCollapsed(previous.requirementsCollapsed)
        setCollapsedYears(previous.collapsedYears)
      })
    }
    window.addEventListener('beforeprint', beforePrint)
    window.addEventListener('afterprint', afterPrint)
    return () => {
      window.removeEventListener('beforeprint', beforePrint)
      window.removeEventListener('afterprint', afterPrint)
    }
  }, [catalogCollapsed, requirementsCollapsed, collapsedYears])
  useEffect(() => {
    if (!plan.quickStartCompleted && !planHasCoursework) setQuickStartOpen(true)
    else setQuickStartOpen(false)
  }, [workspace.activePlanId, plan.quickStartCompleted, planHasCoursework])
  const update = (next: Plan) => setWorkspace((current) => ({ ...current, plans: current.plans.map((entry) => entry.id === current.activePlanId ? { ...entry, data: next } : entry) }))
  const finishQuickStart = (addSuggestedCourses: boolean) => {
    const years = Object.fromEntries(gradeList.map((grade) => [grade, [...(plan.years[grade] ?? [])]])) as Record<number, Selection[]>
    const customCourses = [...plan.customCourses]
    if (addSuggestedCourses) {
      for (const grade of gradeList) {
        const suggestions = quickStartConfig.grades[String(grade) as keyof typeof quickStartConfig.grades] as QuickStartSuggestion[]
        for (const suggestion of suggestions) {
          const ids = useAdvancedQuickStart ? suggestion.advanced ?? suggestion.standard : suggestion.standard
          for (const courseId of ids) {
            if (!courses.some((course) => course.id === courseId)) continue
            if (!years[grade].some((selection) => selection.courseId === courseId)) years[grade].push({ instanceId: crypto.randomUUID(), courseId })
          }
        }
      }
      const mathPlacementKey = middleSchoolMathCourses.includes('geometry')
        ? 'geometryCompleted'
        : middleSchoolMathCourses.includes('intermediate-algebra')
          ? 'intermediateAlgebraCompleted'
          : 'noHighSchoolMathCompleted'
      const mathCourses = quickStartConfig.mathSequence[mathPlacementKey][useAdvancedQuickStart ? 'honors' : 'standard']
      for (const placement of mathCourses) {
        if (!courses.some((course) => course.id === placement.courseId)) continue
        if (!years[placement.grade].some((selection) => selection.courseId === placement.courseId)) years[placement.grade].push({ instanceId: crypto.randomUUID(), courseId: placement.courseId })
      }
      const completedMathCourses = [
        ...(middleSchoolMathCourses.includes('intermediate-algebra') ? ['74001+74002'] : []),
        ...(middleSchoolMathCourses.includes('geometry') ? ['74011+74012+74013'] : []),
      ]
      for (const courseId of completedMathCourses) {
        const course = courses.find((item) => item.id === courseId)
        if (!course || customCourses.some((item) => item.catalogCourseId === courseId)) continue
        customCourses.push({
          id: crypto.randomUUID(),
          catalogCourseId: course.id,
          name: course.name,
          credits: credit(course),
          requirementTargetId: requirementMatchForCourse(course),
        })
      }
    }
    update({ ...plan, years, customCourses, quickStartCompleted: true })
    setQuickStartOpen(false)
  }
  const switchPlan = (id: string) => setWorkspace((current) => ({ ...current, activePlanId: id }))
  const createPlan = () => {
    const id = crypto.randomUUID()
    const data = { ...defaultPlan, name: `Plan ${workspace.plans.length + 1}` }
    setWorkspace((current) => ({ activePlanId: id, plans: [...current.plans, { id, data }] }))
    setPlanManagerOpen(false)
    setUseAdvancedQuickStart(false)
    setMiddleSchoolMathCourses([])
    setQuickStartOpen(true)
  }
  const duplicatePlan = () => {
    const id = crypto.randomUUID()
    const existingNames = new Set(workspace.plans.map((entry) => entry.data.name.trim().toLowerCase()))
    const baseName = `${plan.name} copy`
    let name = baseName
    let suffix = 2
    while (existingNames.has(name.toLowerCase())) name = `${baseName} ${suffix++}`
    const customIds = new Map(plan.customCourses.map((course) => [course.id, crypto.randomUUID()]))
    const duplicate: Plan = {
      ...JSON.parse(JSON.stringify(plan)) as Plan,
      name,
      years: Object.fromEntries(gradeList.map((grade) => [grade, (plan.years[grade] ?? []).map((selection) => ({ ...selection, instanceId: crypto.randomUUID(), ...(selection.customCourseId ? { customCourseId: customIds.get(selection.customCourseId) ?? selection.customCourseId } : {}) }))])),
      customCourses: plan.customCourses.map((course) => ({ ...course, id: customIds.get(course.id)! })),
      middleSchoolCourses: plan.middleSchoolCourses.map((course) => ({ ...course, instanceId: crypto.randomUUID() })),
      offYearCourses: plan.offYearCourses.map((course) => ({ ...course, instanceId: crypto.randomUUID() })),
    }
    setWorkspace((current) => ({ activePlanId: id, plans: [...current.plans, { id, data: duplicate }] }))
    setPlanManagerOpen(false)
  }
  const deletePlan = () => {
    if (workspace.plans.length <= 1) return
    const remaining = workspace.plans.filter((entry) => entry.id !== workspace.activePlanId)
    setWorkspace({ activePlanId: remaining[0].id, plans: remaining })
    setConfirmDeletePlan(false)
  }
  const exportPlan = () => {
    const blob = new Blob([JSON.stringify({ format: 'gradpath-plan', version: 1, plan }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${plan.name.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'graduation-plan'}.json`
    link.click()
    URL.revokeObjectURL(url)
  }
  const importPlan = async (file?: File) => {
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text()) as { format?: string; version?: number; plan?: Partial<Plan> } & Partial<Plan>
      const imported = parsed.format === 'gradpath-plan' ? parsed.plan : parsed
      if (!imported || typeof imported.name !== 'string' || !imported.years || !gradeList.every((grade) => Array.isArray(imported.years?.[grade])) || !Array.isArray(imported.favorites) || !Array.isArray(imported.customCourses) || !Array.isArray(imported.middleSchoolCourses) || !Array.isArray(imported.offYearCourses)) throw new Error('This file does not contain a valid GradPath plan.')
      const id = crypto.randomUUID()
      const data = normalizePlan(imported)
      setWorkspace((current) => ({ activePlanId: id, plans: [...current.plans, { id, data }] }))
      setImportError('')
      setPlanManagerOpen(false)
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Could not import this plan file.')
    } finally {
      if (importInputRef.current) importInputRef.current.value = ''
    }
  }
  const requirementsEvaluation = useMemo(() => {
    const plannedCustomIds = new Set(gradeList.flatMap((grade) => (plan.years[grade] ?? []).map((selection) => selection.customCourseId).filter(Boolean)))
    const otherCourseRecords = plan.customCourses.map((course) => {
      const planned = plannedCustomIds.has(course.id)
      const courseGrade = planned ? gradeList.find((grade) => plan.years[grade].some((selection) => selection.customCourseId === course.id)) : undefined
      return { instanceId: course.id, kind: 'off-year' as const, name: course.name, credits: course.credits, timing: courseGrade ? `Grade ${courseGrade}` : 'Other courses', status: planned ? 'planned' as const : 'completed' as const, deliveryType: 'other' as const, approvalStatus: 'approved' as const, requirementTargetId: course.requirementTargetId, ...(course.notes ? { notes: course.notes } : {}) }
    })
    const catalogYears = Object.fromEntries(gradeList.map((grade) => [grade, (plan.years[grade] ?? []).filter((selection) => selection.courseId).map((selection) => ({ instanceId: selection.instanceId, courseId: selection.courseId! }))]))
    return evaluateGraduationRequirements(courses, catalogYears, [...plan.middleSchoolCourses, ...plan.offYearCourses, ...otherCourseRecords])
  }, [plan.years, plan.middleSchoolCourses, plan.offYearCourses, plan.customCourses])
  const subjects = useMemo(() => ['All subjects', ...Array.from(new Set(courses.map((c) => c.subjectArea).filter(Boolean) as string[])).sort()], [])
  const results = useMemo(() => sortedCourses.filter((course) => {
    const text = `${course.id} ${course.name} ${course.description}`.toLowerCase()
    return text.includes(query.toLowerCase()) && (subject === 'All subjects' || course.subjectArea === subject) && (targetGrade === 'all' || courseAllowedInGrade(course, targetGrade)) && (!shortlistOnly || plan.favorites.includes(course.id)) && (!requiredCoursesOnly || course.required === true)
  }), [query, subject, targetGrade, shortlistOnly, requiredCoursesOnly, plan.favorites])
  const plannedCount = gradeList.reduce((sum, grade) => sum + (plan.years[grade]?.length ?? 0), 0)
  const plannedCredits = requirementsEvaluation.projectedCreditsTotal
  const allRequirementsMet = requirementsEvaluation.categories.every((category) => category.status === 'planned')
  const otherCoursesNotInPlan = plan.customCourses.filter((course) => !gradeList.some((grade) => plan.years[grade].some((selection) => selection.customCourseId === course.id)))
  const addCourse = (course: Course, grade: number) => update({ ...plan, years: { ...plan.years, [grade]: [...plan.years[grade], { instanceId: crypto.randomUUID(), courseId: course.id }] } })
  const addCustomCourse = (course: Omit<CustomCourse, 'id'>) => update({ ...plan, customCourses: [...plan.customCourses, { ...course, id: crypto.randomUUID() }] })
  const addCatalogCourseToOther = (courseId: string) => {
    const course = courses.find((item) => item.id === courseId)
    if (!course || plan.customCourses.some((item) => item.catalogCourseId === courseId)) return
    addCustomCourse({ catalogCourseId: course.id, name: course.name, credits: credit(course), requirementTargetId: requirementMatchForCourse(course) })
  }
  const removeCustomCourse = (id: string) => update({ ...plan, customCourses: plan.customCourses.filter((course) => course.id !== id), years: Object.fromEntries(gradeList.map((grade) => [grade, plan.years[grade].filter((selection) => selection.customCourseId !== id)])) })
  const addCustomCourseToGrade = (courseId: string, grade: number) => {
    const existing = gradeList.flatMap((plannedGrade) => (plan.years[plannedGrade] ?? []).map((selection) => ({ grade: plannedGrade, selection }))).find(({ selection }) => selection.customCourseId === courseId)
    if (existing) {
      if (existing.grade === grade) return
      update({ ...plan, years: { ...plan.years, [existing.grade]: plan.years[existing.grade].filter((selection) => selection.instanceId !== existing.selection.instanceId), [grade]: [...plan.years[grade], existing.selection] } })
      return
    }
    update({ ...plan, years: { ...plan.years, [grade]: [...plan.years[grade], { instanceId: crypto.randomUUID(), customCourseId: courseId }] } })
  }
  const addOtherCourseToGrade = (id: string, grade: number) => {
    const otherCourse = plan.customCourses.find((item) => item.id === id)
    if (!otherCourse) return
    if (otherCourse.catalogCourseId) {
      const catalogCourse = courses.find((item) => item.id === otherCourse.catalogCourseId)
      if (!catalogCourse) return
      update({ ...plan, customCourses: plan.customCourses.filter((item) => item.id !== otherCourse.id), years: { ...plan.years, [grade]: [...plan.years[grade], { instanceId: crypto.randomUUID(), courseId: catalogCourse.id }] } })
      return
    }
    addCustomCourseToGrade(id, grade)
  }
  const removeCourse = (grade: number, instanceId: string) => update({ ...plan, years: { ...plan.years, [grade]: plan.years[grade].filter((c) => c.instanceId !== instanceId) } })
  const moveSelectionToPosition = (fromGrade: number, instanceId: string, toGrade: number, beforeInstanceId: string) => {
    const sourceItems = plan.years[fromGrade] ?? []
    const sourceIndex = sourceItems.findIndex((item) => item.instanceId === instanceId)
    if (sourceIndex < 0 || (fromGrade === toGrade && instanceId === beforeInstanceId)) return
    const [selection] = sourceItems.slice(sourceIndex, sourceIndex + 1)
    const fromItems = sourceItems.filter((item) => item.instanceId !== instanceId)
    const toItems = fromGrade === toGrade ? [...fromItems] : [...(plan.years[toGrade] ?? [])]
    let insertAt = toItems.findIndex((item) => item.instanceId === beforeInstanceId)
    if (insertAt < 0) insertAt = toItems.length
    toItems.splice(insertAt, 0, selection)
    update({ ...plan, years: { ...plan.years, [fromGrade]: fromItems, [toGrade]: toItems } })
  }
  const removeCoursework = (kind: CourseworkRecord['kind'], instanceId: string) => {
    const target = kind === 'middle-school' ? 'middleSchoolCourses' : 'offYearCourses'
    update({ ...plan, [target]: plan[target].filter((record) => record.instanceId !== instanceId) })
  }
  const toggleFavorite = (id: string) => update({ ...plan, favorites: plan.favorites.includes(id) ? plan.favorites.filter((x) => x !== id) : [...plan.favorites, id] })
  const prerequisiteMissing = (course: Course, grade: number) => {
    if (course.prerequisites.length === 0) return []
    const hasPlannedOption = course.prerequisites.some((id) => {
      const prerequisite = courses.find((item) => item.id === id)
      const prerequisiteName = prerequisite?.name.trim().toLowerCase()
      const inPlan = gradeList.some((g) => g <= grade && plan.years[g].some((item) => item.courseId === id))
      const inOtherCourses = plan.customCourses.some((item) => item.catalogCourseId === id || (prerequisiteName && item.name.trim().toLowerCase() === prerequisiteName))
      const completedOffYear = [...plan.middleSchoolCourses, ...plan.offYearCourses].some((item) => prerequisiteName && item.status !== 'planned' && item.name.trim().toLowerCase() === prerequisiteName)
      return inPlan || inOtherCourses || completedOffYear
    })
    return hasPlannedOption ? [] : course.prerequisites
  }

  const handleDragEnd = (event: { canceled: boolean; operation: { source: { data: Record<string, unknown> } | null; target: { data: Record<string, unknown> } | null } }) => {
    if (event.canceled || !event.operation.source || !event.operation.target) return
    const source = event.operation.source.data
    const target = event.operation.target.data
    if (target.kind === 'other-courses' && source.kind === 'catalog' && typeof source.courseId === 'string') {
      addCatalogCourseToOther(source.courseId)
      return
    }
    if (target.kind === 'other-courses' && source.kind === 'selection' && typeof source.instanceId === 'string' && typeof source.fromGrade === 'number') {
      const selection = plan.years[source.fromGrade]?.find((item) => item.instanceId === source.instanceId)
      if (selection?.courseId) {
        const course = courses.find((item) => item.id === selection.courseId)
        const customCourses = course && !plan.customCourses.some((item) => item.catalogCourseId === course.id)
          ? [...plan.customCourses, { id: crypto.randomUUID(), catalogCourseId: course.id, name: course.name, credits: credit(course), requirementTargetId: requirementMatchForCourse(course) }]
          : plan.customCourses
        update({ ...plan, customCourses, years: { ...plan.years, [source.fromGrade]: plan.years[source.fromGrade].filter((item) => item.instanceId !== source.instanceId) } })
      }
      return
    }
    if (source.kind === 'selection' && target.kind === 'planned-target' && typeof source.instanceId === 'string' && typeof source.fromGrade === 'number' && typeof target.instanceId === 'string' && typeof target.grade === 'number') {
      moveSelectionToPosition(source.fromGrade, source.instanceId, target.grade, target.instanceId)
      return
    }
    // Planned course cards are higher priority drop targets inside each year.
    // Treat one as the destination year when the dragged item comes from the
    // catalog or Other courses; otherwise a populated year swallows the drop.
    const destinationGrade = target.kind === 'grade' || target.kind === 'planned-target' ? target.grade : undefined
    if (typeof destinationGrade !== 'number') return
    if (source.kind === 'catalog' && typeof source.courseId === 'string') {
      const course = courses.find((item) => item.id === source.courseId)
      if (course) addCourse(course, destinationGrade)
    } else if (source.kind === 'custom-course' && typeof source.customCourseId === 'string') {
      addOtherCourseToGrade(source.customCourseId, destinationGrade)
    } else if (source.kind === 'selection' && typeof source.instanceId === 'string' && typeof source.fromGrade === 'number') {
      const selection = plan.years[source.fromGrade].find((item) => item.instanceId === source.instanceId)
      if (!selection) return
      if (source.fromGrade === destinationGrade) {
        const items = plan.years[destinationGrade]
        if (items.at(-1)?.instanceId === selection.instanceId) return
        update({ ...plan, years: { ...plan.years, [destinationGrade]: [...items.filter((item) => item.instanceId !== selection.instanceId), selection] } })
        return
      }
      update({ ...plan, years: { ...plan.years, [source.fromGrade]: plan.years[source.fromGrade].filter((item) => item.instanceId !== source.instanceId), [destinationGrade]: [...plan.years[destinationGrade], selection] } })
    }
  }

  return <DragDropProvider onDragEnd={handleDragEnd}><div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#top"><span className="brand-mark">G</span><span>Grad<span className="brand-light">Path</span><small>ANOKA-HENNEPIN · 2027–28</small></span></a>
      <div className="header-credit-meter" aria-label={`${plannedCredits.toFixed(1)} of ${requirementsEvaluation.requiredTotalCredits} projected credits; ${plannedCount} courses planned`}>
        <div className="header-credit-label"><strong>{plannedCredits.toFixed(1)}</strong><span>/ {requirementsEvaluation.requiredTotalCredits.toFixed(1)} credits</span></div>
        <div className="header-credit-bar"><span style={{ width: `${Math.min(100, plannedCredits / requirementsEvaluation.requiredTotalCredits * 100)}%` }} /></div>
        <span className="header-course-count">{plannedCount} courses planned</span>
        {allRequirementsMet && <span className="graduation-met-indicator" aria-label="All graduation requirements met" title="This plan meets all listed graduation requirements"><span aria-hidden="true">🎓</span><span className="graduation-met-label">Requirements met</span></span>}
      </div>
      <div className="top-actions">
        {planNameEdit ? <Form.Control size="sm" className="plan-name-input" aria-label="Plan name" value={plan.name} autoFocus onBlur={() => setPlanNameEdit(false)} onChange={(e) => update({ ...plan, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && setPlanNameEdit(false)} /> : <button className="plan-switch" onClick={() => setPlanNameEdit(true)} title="Rename plan">{plan.name} <span>✎</span></button>}
        <Button variant="outline-dark" className="manage-plans-button" onClick={() => { setImportError(''); setPlanManagerOpen(true) }}>Plans</Button>
        <Button variant="outline-dark" className="print-button" onClick={() => window.print()}><span>↥</span> Print plan</Button>
      </div>
    </header>
    <Modal show={quickStartOpen} onHide={() => finishQuickStart(false)} centered>
      <Modal.Header closeButton><div><div className="eyebrow">QUICK START</div><Modal.Title>Start with suggested courses?</Modal.Title></div></Modal.Header>
      <Modal.Body>
        <p>We can add suggested courses for Grades 9–12 to the matching years. You can edit or remove any course afterward.</p>
        <fieldset className="mb-3"><legend className="fs-6">Have you completed either of these high-school math courses in middle school?</legend>
          <Form.Check type="checkbox" id="quick-start-ms-intermediate-algebra" className="mb-2" label="HS Intermediate Algebra" checked={middleSchoolMathCourses.includes('intermediate-algebra')} onChange={(event) => setMiddleSchoolMathCourses((current) => event.target.checked ? [...current, 'intermediate-algebra'] : current.filter((course) => course !== 'intermediate-algebra'))} />
          <Form.Check type="checkbox" id="quick-start-ms-geometry" label="HS Geometry with College Foundations" checked={middleSchoolMathCourses.includes('geometry')} onChange={(event) => setMiddleSchoolMathCourses((current) => event.target.checked ? [...current, 'geometry'] : current.filter((course) => course !== 'geometry'))} />
          <small className="text-muted">Select both if you completed both; leave unchecked if neither. Selected courses are added to Other courses and count toward math requirements.</small>
        </fieldset>
        <fieldset><legend className="fs-6">Which course level would you prefer?</legend>
          <Form.Check type="radio" id="quick-start-standard" name="quick-start-level" className="mb-2" label="Standard math courses" checked={!useAdvancedQuickStart} onChange={() => setUseAdvancedQuickStart(false)} />
          <Form.Check type="radio" id="quick-start-advanced" name="quick-start-level" label="Honors math, and Honors/AP/IB options where available" checked={useAdvancedQuickStart} onChange={() => setUseAdvancedQuickStart(true)} />
        </fieldset>
      </Modal.Body>
      <Modal.Footer><Button variant="light" onClick={() => finishQuickStart(false)}>Start with an empty plan</Button><Button className="add-primary" onClick={() => finishQuickStart(true)}>Add suggested courses</Button></Modal.Footer>
    </Modal>
    <Modal show={planManagerOpen} onHide={() => { setPlanManagerOpen(false); setConfirmDeletePlan(false) }} centered>
      <Modal.Header closeButton><div><div className="eyebrow">GRADPATH</div><Modal.Title>{confirmDeletePlan ? 'Delete plan?' : 'Manage plans'}</Modal.Title></div></Modal.Header>
      <Modal.Body className="plan-manager">
        {confirmDeletePlan ? <><p className="plan-delete-confirmation">Delete <strong>{plan.name}</strong>? This permanently removes the plan and its coursework. This action can’t be undone.</p><div className="plan-manager-actions"><Button variant="light" onClick={() => setConfirmDeletePlan(false)}>Cancel</Button><Button variant="danger" disabled={workspace.plans.length === 1} onClick={deletePlan}>Delete plan</Button></div></> : <>
        <Form.Group><Form.Label>Current plan</Form.Label><Form.Select aria-label="Current plan" value={workspace.activePlanId} onChange={(event) => switchPlan(event.target.value)}>{workspace.plans.map((entry) => <option key={entry.id} value={entry.id}>{entry.data.name}</option>)}</Form.Select></Form.Group>
        <div className="plan-manager-actions"><Button className="add-primary" onClick={createPlan}>+ New plan</Button><Button variant="outline-dark" onClick={duplicatePlan}>Duplicate current plan</Button><Button variant="outline-danger" disabled={workspace.plans.length === 1} onClick={() => setConfirmDeletePlan(true)}>Delete current plan</Button></div>
        <div className="plan-manager-actions"><Button variant="outline-dark" onClick={exportPlan}>Export current plan</Button><Button variant="outline-dark" onClick={() => importInputRef.current?.click()}>Import plan</Button><input ref={importInputRef} className="visually-hidden" type="file" accept="application/json,.json" aria-label="Import plan JSON file" onChange={(event) => void importPlan(event.target.files?.[0])} /></div>
        {workspace.plans.length === 1 && <small className="plan-manager-note">At least one plan must remain saved.</small>}
        {importError && <div className="coursework-form-error" role="alert">{importError}</div>}
        </>}
      </Modal.Body>
    </Modal>
    <main id="top" className="page-wrap">
      <div className="intro-row"><div><div className="eyebrow">YOUR NEXT FOUR YEARS</div><h1>Build your high school plan.</h1><p className="subtitle">Explore courses, map out your years, and see how your choices add up.</p></div></div>
      <div className={`content-grid ${catalogCollapsed ? 'catalog-is-collapsed' : ''} ${requirementsCollapsed ? 'requirements-are-collapsed' : ''}`}>
        <aside className={`catalog-panel ${catalogCollapsed ? 'is-collapsed' : ''}`}>
          {catalogCollapsed ? <button className="collapsed-panel-toggle" onClick={() => setCatalogCollapsed(false)} aria-label="Expand course catalog" title="Expand course catalog">⌄<span>Find Class</span></button> : <><div className="panel-heading"><div><span className="eyebrow">COURSE CATALOG</span><h2>Find your next class</h2></div><span className="catalog-count">{courses.length}</span><button className="collapse-panel-button" onClick={() => setCatalogCollapsed(true)} aria-label="Collapse course catalog" title="Collapse course catalog">‹</button></div>
          <div className="catalog-controls"><div className="searchbox"><span>⌕</span><Form.Control aria-label="Search courses" placeholder="Search courses or ID..." value={query} onChange={(e) => setQuery(e.target.value)} /></div><div className="filter-row"><Form.Select aria-label="Subject area" value={subject} onChange={(e) => setSubject(e.target.value)}>{subjects.map((s) => <option key={s}>{s}</option>)}</Form.Select><Form.Select aria-label="Planning grade" value={targetGrade} onChange={(e) => setTargetGrade(e.target.value === 'all' ? 'all' : Number(e.target.value))}><option value="all">All grades</option>{gradeList.map((grade) => <option key={grade} value={grade}>Grade {grade}</option>)}</Form.Select></div><Form.Check className="required-course-filter" type="checkbox" id="required-courses-only" label="Required courses only" checked={requiredCoursesOnly} onChange={(event) => setRequiredCoursesOnly(event.target.checked)} /></div>
          <Nav className="catalog-tabs"><Nav.Item><button className={tab === 'planner' ? 'active' : ''} onClick={() => { setTab('planner'); setShortlistOnly(false) }}>All courses <span>{courses.length}</span></button></Nav.Item><Nav.Item><button className={tab === 'shortlist' ? 'active' : ''} onClick={() => { setTab('shortlist'); setShortlistOnly(true) }}>★ Shortlist <span>{plan.favorites.length}</span></button></Nav.Item></Nav>
          <div className="course-results">{results.map((course) => <article className={`course-result requirement-course requirement-${requirementCategoryForCourse(course)}`} key={course.id}><DragHandle id={`catalog-${course.id}`} data={{ kind: 'catalog', courseId: course.id }} label={`Drag ${course.name} to a grade`} /><button className="course-info" onClick={() => setSelectedCourse(course)}><span className="course-result-heading"><span className="course-id">{course.id}</span><span className={`course-category-badge requirement-${requirementCategoryForCourse(course)}`}>{requirementNameForCourse(course)}</span>{course.honors && <span className="honors-course-badge" role="img" aria-label="Honors course" title="Honors course">H</span>}{course.ib && <span className="ib-course-badge" role="img" aria-label="International Baccalaureate course" title="International Baccalaureate course">IB</span>}</span><strong>{course.name}</strong><span className="course-meta">{course.lengthTrimesters} trimester{course.lengthTrimesters > 1 ? 's' : ''} <i>·</i> {credit(course).toFixed(1)} credits</span></button><button className={`star-btn ${plan.favorites.includes(course.id) ? 'starred' : ''}`} aria-label={`${plan.favorites.includes(course.id) ? 'Remove' : 'Add'} ${course.name} ${plan.favorites.includes(course.id) ? 'from' : 'to'} shortlist`} onClick={() => toggleFavorite(course.id)}>{plan.favorites.includes(course.id) ? '★' : '☆'}</button><Button size="sm" className="add-course" onClick={() => typeof targetGrade === 'number' ? addCourse(course, targetGrade) : setSelectedCourse(course)} aria-label={typeof targetGrade === 'number' ? `Add ${course.name} to grade ${targetGrade}` : `Choose a grade for ${course.name}`}>+</Button></article>)}{results.length === 0 && <div className="empty-results">{shortlistOnly ? 'No saved courses yet. Star a course to keep it here.' : 'No courses match that search.'}</div>}</div>
          <div className="catalog-foot"><span className="drag-instructions">⠿ Drag a course to a grade · {targetGrade === 'all' ? '+ choose a grade' : `+ quick-adds to Grade ${targetGrade}`}</span><span>{targetGrade === 'all' ? 'All grades shows the full catalog' : 'Grade filter shows courses with listed eligibility'}</span></div></>}
        </aside>
        <section className="plan-panel"><div className="plan-heading"><div><span className="eyebrow">FOUR-YEAR OVERVIEW</span><h2>{plan.name}</h2></div><button className="text-action" onClick={() => setPlanNameEdit(true)}>✎ Rename plan</button></div>{collapsedYears.length > 0 && <div className="collapsed-year-controls" aria-label="Collapsed years">{gradeList.filter((grade) => collapsedYears.includes(grade)).map((grade) => { const collapsedCreditTotal = (plan.years[grade] ?? []).reduce((sum, selection) => { const course = courses.find((item) => item.id === selection.courseId); const custom = plan.customCourses.find((item) => item.id === selection.customCourseId); return sum + (course ? credit(course) : custom?.credits ?? 0) }, 0); return <button key={grade} onClick={() => setCollapsedYears((current) => current.filter((item) => item !== grade))} aria-label={`Expand Grade ${grade}`}>Grade {grade} <span>{collapsedCreditTotal.toFixed(1)} / 7.5 cr.</span>＋</button> })}</div>}<div className="plan-columns"><div className="year-grid" style={collapsedYears.length ? { gridTemplateColumns: `repeat(${gradeList.length - collapsedYears.length}, minmax(0, 1fr))` } : undefined}>{gradeList.filter((grade) => !collapsedYears.includes(grade)).map((grade) => { const selections = plan.years[grade] ?? []; const sequenceIssues = selections.some((selection) => { if (!selection.courseId) return false; const sequence = prerequisiteSequenceLength(selection.courseId, grade, plan.years); return sequence.hasSameYearPrerequisite && sequence.trimesters > 3 }); const fits = yearFits(grade, selections, plan.customCourses, plan.years); const gradeIssues = selections.some((selection) => { const course = courses.find((c) => c.id === selection.courseId); return course && !courseAllowedInGrade(course, grade) }); const creditTotal = selections.reduce((sum, selection) => { const c = courses.find((course) => course.id === selection.courseId); const custom = plan.customCourses.find((item) => item.id === selection.customCourseId); return sum + (c ? credit(c) : custom?.credits ?? 0) }, 0); return <DropYear grade={grade} className="year-card" key={grade}><div className="year-top"><div><span className="year-label">YEAR {grade - 8}</span><h3>Grade {grade}</h3></div><div className="year-controls"><span className="year-credit">{creditTotal.toFixed(1)} <small>CR</small></span><button className="year-collapse-toggle" onClick={() => setCollapsedYears((current) => current.includes(grade) ? current : [...current, grade])} aria-label={`Collapse Grade ${grade}`} aria-expanded="true">⌃</button></div></div><div className="year-meter"><span style={{ width: `${Math.min(100, (selections.reduce((s, i) => s + (courses.find((c) => c.id === i.courseId)?.lengthTrimesters ?? Math.round((plan.customCourses.find((item) => item.id === i.customCourseId)?.credits ?? 0.5) * 2)), 0) / 15) * 100)}%` }} /></div><div className="year-capacity">{selections.length} course{selections.length !== 1 ? 's' : ''}<span>7.5 credits max</span></div><div className="year-course-list">{selections.map((selection) => { const course = courses.find((c) => c.id === selection.courseId); const custom = plan.customCourses.find((item) => item.id === selection.customCourseId); if (!course && !custom) return null; const courseName = course?.name ?? custom!.name; const courseId = course?.id ?? 'Custom course'; const courseCredits = course ? credit(course) : custom!.credits; const missing = course ? prerequisiteMissing(course, grade) : []; const sequence = course ? prerequisiteSequenceLength(course.id, grade, plan.years) : null; const wrongGrade = !!course && !courseAllowedInGrade(course, grade); const repeated = gradeList.some((g) => g !== grade && plan.years[g].some((x) => course ? x.courseId === course.id : x.customCourseId === custom!.id)) || selections.filter((x) => course ? x.courseId === course.id : x.customCourseId === custom!.id).length > 1; return <DraggableSelection id={`selection-${selection.instanceId}`} data={{ kind: 'selection', instanceId: selection.instanceId, fromGrade: grade }} label={`Drag ${courseName} to reorder or move to another grade`} className={`requirement-course requirement-${requirementCategoryForTarget(course ? requirementMatchForCourse(course) : custom!.requirementTargetId)}`} key={selection.instanceId}><button className={`planned-course-info requirement-course requirement-${requirementCategoryForTarget(course ? requirementMatchForCourse(course) : custom!.requirementTargetId)}`} onClick={() => { if (course) setSelectedCourse(course); else if (custom?.catalogCourseId) setSelectedCourse(courses.find((item) => item.id === custom.catalogCourseId) ?? null); else if (custom) setEditingCustomCourse(custom) }}><span className="planned-course-code"><span>{courseId}</span>{course?.honors && <span className="honors-course-badge" role="img" aria-label="Honors course" title="Honors course">H</span>}{course?.ib && <span className="ib-course-badge" role="img" aria-label="International Baccalaureate course" title="International Baccalaureate course">IB</span>}</span><strong>{courseName}</strong><small>{courseCredits.toFixed(1)} cr.</small></button>{custom?.notes && <div className="planned-custom-notes">{custom.notes}</div>}<button className="remove-course" aria-label={`Remove ${courseName} from grade ${grade}`} onClick={() => removeCourse(grade, selection.instanceId)}>×</button>{wrongGrade && <div className="course-warning grade-warning" role="alert">Listed for {gradeRangeLabel(course!.grades!)}; Grade {grade} is outside that range.</div>}{missing.length > 0 && <div className="course-warning">No listed prerequisite option planned in grade {grade} or earlier: {missing.map((id) => courses.find((item) => item.id === id)?.name ?? id).join(" / ")}</div>}{sequence?.hasSameYearPrerequisite && sequence.trimesters > 3 && <div className="course-warning" role="alert">The prerequisite sequence needs {sequence.trimesters} trimesters, but a school year has only 3. Plan the prerequisite in an earlier grade.</div>}{repeated && <div className="course-warning">Repeated course · credit needs review</div>}</DraggableSelection> })}{selections.length === 0 && <div className="year-empty"><span>＋</span><p>Drop a course here</p><small>or use Add in the catalog</small></div>}</div><div className={`fit-note ${fits ? 'fit' : 'over'}`}><span>{fits ? '✓' : '!'}</span>{gradeIssues ? 'Course year restriction needs attention' : sequenceIssues ? 'Prerequisite sequence exceeds three trimesters' : fits ? 'Schedule appears feasible' : 'Selections may not fit'}</div></DropYear> })}</div>
          <CourseworkManager middleSchoolCourses={plan.middleSchoolCourses} offYearCourses={plan.offYearCourses} customCourses={otherCoursesNotInPlan} editingCourse={editingCustomCourse} onAdd={addCustomCourse} onUpdateCustom={(id, course) => update({ ...plan, customCourses: plan.customCourses.map((item) => item.id === id ? { ...item, ...course } : item) })} onEditCustom={setEditingCustomCourse} onViewCatalogCourse={(id) => setSelectedCourse(courses.find((item) => item.id === id) ?? null)} onRemoveCustom={removeCustomCourse} onRemoveLegacy={removeCoursework} />
          </div>
        </section>
        <GraduationRequirementsPanel evaluation={requirementsEvaluation} collapsed={requirementsCollapsed} onToggle={() => setRequirementsCollapsed((value) => !value)} />
      </div>
      <footer className="page-footer"><span>Made for planning, not final scheduling.</span><span>Your plan is saved on this device automatically.</span></footer>
    </main>
    <Modal show={!!selectedCourse} onHide={() => setSelectedCourse(null)} centered><Modal.Header closeButton><div><div className="eyebrow">COURSE DETAILS · {selectedCourse?.id}</div><Modal.Title>{selectedCourse?.name}</Modal.Title></div></Modal.Header><Modal.Body>{selectedCourse && <><p>{selectedCourse.description || 'No description provided in the catalog.'}</p><div className="detail-tags"><Badge bg="light" text="dark">{selectedCourse.lengthTrimesters} trimester{selectedCourse.lengthTrimesters > 1 ? 's' : ''}</Badge><Badge bg="light" text="dark">{credit(selectedCourse).toFixed(1)} credits</Badge>{selectedCourse.subjectArea && <Badge bg="light" text="dark">{selectedCourse.subjectArea}</Badge>}{selectedCourse.grades && <Badge bg="light" text="dark">{gradeRangeLabel(selectedCourse.grades)}</Badge>}{selectedCourse.honors && <Badge bg="warning" text="dark">Honors</Badge>}{selectedCourse.ib && <Badge bg="primary">IB</Badge>}</div><div className="detail-prereq"><strong>Prerequisites</strong><p>{selectedCourse.prerequisites.length ? selectedCourse.prerequisites.map((id) => courses.find((c) => c.id === id)?.name ?? `Course ${id}`).join(', ') : 'None listed'}</p></div></>}</Modal.Body><Modal.Footer><Button variant="light" onClick={() => selectedCourse && toggleFavorite(selectedCourse.id)}>{selectedCourse && plan.favorites.includes(selectedCourse.id) ? '★ Saved to shortlist' : '☆ Add to shortlist'}</Button><Button variant="outline-dark" disabled={!!selectedCourse && plan.customCourses.some((item) => item.catalogCourseId === selectedCourse.id)} onClick={() => { if (selectedCourse) addCatalogCourseToOther(selectedCourse.id); setSelectedCourse(null) }}>{selectedCourse && plan.customCourses.some((item) => item.catalogCourseId === selectedCourse.id) ? "In Other courses" : "Add to Other courses"}</Button><div className="modal-grade-actions" aria-label="Add course to grade">{gradeList.map((grade) => <Button className="add-primary" key={grade} onClick={() => { if (selectedCourse) addCourse(selectedCourse, grade); setSelectedCourse(null) }}>Add to Grade {grade}</Button>)}</div></Modal.Footer></Modal>
  </div></DragDropProvider>
}

export default App
