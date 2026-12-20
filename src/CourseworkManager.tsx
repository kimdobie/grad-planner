import { useEffect, useState } from 'react'
import { Button, Form, Modal } from 'react-bootstrap'
import { useDraggable, useDroppable } from '@dnd-kit/react'
import { graduationRequirements, type CourseworkRecord, type CustomCourse } from './domain/graduationRequirements'

type CourseworkKind = CourseworkRecord['kind']
type Props = {
  middleSchoolCourses: CourseworkRecord[]
  offYearCourses: CourseworkRecord[]
  customCourses: CustomCourse[]
  editingCourse: CustomCourse | null
  onAdd: (course: Omit<CustomCourse, 'id'>) => void
  onUpdateCustom: (id: string, course: Omit<CustomCourse, 'id'>) => void
  onEditCustom: (course: CustomCourse | null) => void
  onViewCatalogCourse: (id: string) => void
  onRemoveCustom: (id: string) => void
  onRemoveLegacy: (kind: CourseworkKind, id: string) => void
}

const requirementTargets = graduationRequirements.flatMap((category) => [
  ...(category.id === 'science' ? [] : [{ id: category.id, label: `${category.name} · category credits` }]),
  ...(category.requiredCourseGroups ?? []).map((group) => ({ id: group.id, label: `${category.name} · ${group.label}` })),
])
const requirementLabel = (id: string) => requirementTargets.find((target) => target.id === id)?.label ?? id

function DraggableCustomCourse({ course, onRemove, onEdit, onViewCatalog }: { course: CustomCourse; onRemove: (id: string) => void; onEdit: (course: CustomCourse) => void; onViewCatalog: (id: string) => void }) {
  const { ref, handleRef, isDragging } = useDraggable({ id: `custom-course-${course.id}`, data: { kind: 'custom-course', customCourseId: course.id } })
  const view = () => course.catalogCourseId ? onViewCatalog(course.catalogCourseId) : onEdit(course)
  return <article ref={ref} className={`other-course-record ${isDragging ? 'dragging' : ''}`}>
    <button ref={handleRef} className="drag-handle other-course-drag" aria-label={`Drag ${course.name} to a grade`} title="Drag course to a grade">⠿</button>
    <button className="other-course-info" onClick={view}><strong>{course.name}</strong><span>{course.credits.toFixed(1)} credits · {requirementLabel(course.requirementTargetId)}</span>{course.notes && <small>{course.notes}</small>}</button>
    <button className="coursework-remove" aria-label={`Remove ${course.name}`} onClick={() => onRemove(course.id)}>×</button>
  </article>
}

function LegacyCourse({ record, kind, onRemove }: { record: CourseworkRecord; kind: CourseworkKind; onRemove: (kind: CourseworkKind, id: string) => void }) {
  return <article className="other-course-record legacy-course-record">
    <span className="legacy-course-mark" aria-hidden="true">·</span>
    <div className="other-course-info"><strong>{record.name}</strong><span>{record.credits.toFixed(1)} credits{record.requirementTargetId ? ` · ${requirementLabel(record.requirementTargetId)}` : ''}</span>{record.notes && <p>{record.notes}</p>}</div>
    <button className="coursework-remove" aria-label={`Remove ${record.name}`} onClick={() => onRemove(kind, record.instanceId)}>×</button>
  </article>
}

export default function CourseworkManager({ middleSchoolCourses, offYearCourses, customCourses, editingCourse, onAdd, onUpdateCustom, onEditCustom, onViewCatalogCourse, onRemoveCustom, onRemoveLegacy }: Props) {
  const { ref: dropRef, isDropTarget } = useDroppable({ id: 'other-courses-drop', data: { kind: 'other-courses' } })
  const [showModal, setShowModal] = useState(false)
  const [name, setName] = useState('')
  const [credits, setCredits] = useState('0.5')
  const [requirementTargetId, setRequirementTargetId] = useState('electives')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (!editingCourse) return
    setName(editingCourse.name)
    setCredits(String(editingCourse.credits))
    setRequirementTargetId(editingCourse.requirementTargetId)
    setNotes(editingCourse.notes ?? '')
    setFormError('')
    setShowModal(true)
  }, [editingCourse])

  const open = () => {
    onEditCustom(null)
    setName('')
    setCredits('0.5')
    setRequirementTargetId('electives')
    setNotes('')
    setFormError('')
    setShowModal(true)
  }
  const save = () => {
    const amount = Number(credits)
    if (!name.trim()) return setFormError('Enter a course name.')
    if (!Number.isFinite(amount) || amount < 0 || Math.round(amount * 2) !== amount * 2) return setFormError('Enter zero or a credit amount in 0.5-credit increments.')
    const course = { name: name.trim(), credits: amount, requirementTargetId, ...(notes.trim() ? { notes: notes.trim() } : {}) }
    if (editingCourse) onUpdateCustom(editingCourse.id, course)
    else onAdd(course)
    setShowModal(false)
    onEditCustom(null)
  }
  const close = () => { setShowModal(false); onEditCustom(null) }
  const legacy = [
    ...middleSchoolCourses.map((record) => ({ record, kind: 'middle-school' as const })),
    ...offYearCourses.map((record) => ({ record, kind: 'off-year' as const })),
  ]

  return <section ref={dropRef} className={`coursework-manager ${isDropTarget ? 'other-course-drop-target' : ''}`}>
    <div className="coursework-section-heading"><div><span className="eyebrow">CUSTOM & PRIOR COURSEWORK</span><h2>Other courses</h2><p>Keep custom, middle-school, summer, and other coursework together. Earlier entries count only if counselor-approved and matched.</p></div><div className="other-course-actions"><Button className="coursework-add" onClick={open}>+ Add course</Button></div></div>
    <div className="other-course-list">
      {customCourses.map((course) => <DraggableCustomCourse key={course.id} course={course} onRemove={onRemoveCustom} onEdit={onEditCustom} onViewCatalog={onViewCatalogCourse} />)}
      {legacy.map(({ record, kind }) => <LegacyCourse key={record.instanceId} record={record} kind={kind} onRemove={onRemoveLegacy} />)}
      {customCourses.length === 0 && legacy.length === 0 && <div className="coursework-empty">Your custom and prior courses will appear here.</div>}
    </div>
    <Modal show={showModal || !!editingCourse} onHide={close} centered>
      <Modal.Header closeButton><div><div className="eyebrow">OTHER COURSES</div><Modal.Title>{editingCourse ? 'Edit custom course' : 'Add a custom course'}</Modal.Title></div></Modal.Header>
      <Modal.Body className="coursework-form">
        {formError && <div className="coursework-form-error" role="alert">{formError}</div>}
        <Form.Group className="mb-3"><Form.Label>Course name</Form.Label><Form.Control autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Algebra I" /></Form.Group>
        <Form.Group className="mb-3"><Form.Label>Credits</Form.Label><Form.Control type="number" min="0" step="0.5" value={credits} onChange={(event) => setCredits(event.target.value)} /></Form.Group>
        <Form.Group className="mb-3"><Form.Label>Requirement match</Form.Label><Form.Select value={requirementTargetId} onChange={(event) => setRequirementTargetId(event.target.value)}>{graduationRequirements.filter((category) => category.id !== 'science').map((category) => <optgroup label={category.name} key={category.id}><option value={category.id}>{category.name} credit category</option>{category.requiredCourseGroups?.map((group) => <option value={group.id} key={group.id}>{group.label}</option>)}</optgroup>)}{graduationRequirements.find((category) => category.id === 'science')?.requiredCourseGroups?.length ? <optgroup label="Science requirements">{graduationRequirements.find((category) => category.id === 'science')?.requiredCourseGroups?.map((group) => <option value={group.id} key={group.id}>{group.label}</option>)}</optgroup> : null}</Form.Select></Form.Group>
        <Form.Group><Form.Label>Notes</Form.Label><Form.Control as="textarea" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional details" /></Form.Group>
      </Modal.Body>
      <Modal.Footer><Button variant="light" onClick={close}>Cancel</Button><Button className="add-primary" onClick={save}>{editingCourse ? 'Save changes' : 'Save course'}</Button></Modal.Footer>
    </Modal>
  </section>
}
