interface StudentsEmptyStateProps {
  hasSearch: boolean
  /** True when the teacher has no students at all (active, on break, or former). */
  rosterEmpty?: boolean
  /** When set and not searching, explain an empty status filter. */
  statusFilter?: 'active' | 'needsSetup' | 'onBreak' | 'former'
}

export function StudentsEmptyState({ hasSearch, rosterEmpty, statusFilter }: StudentsEmptyStateProps) {
  let title = 'No students yet'
  let body = 'Tap Add student to create a profile and start planning classes.'

  if (hasSearch) {
    title = 'No students match your search'
    body = 'Try a different name.'
  } else if (rosterEmpty) {
    title = 'No students yet'
    body = 'Tap Add student to create a profile and start planning classes.'
  } else if (statusFilter === 'needsSetup') {
    title = 'No one needs setup'
    body = 'Everyone on the active roster has a book and a class time.'
  } else if (statusFilter === 'onBreak') {
    title = 'No one on break'
    body = 'Students you put on break will show up here until you restore them.'
  } else if (statusFilter === 'former') {
    title = 'No former students'
    body = 'Students who stopped stay here so you can keep their history.'
  } else if (statusFilter === 'active') {
    title = 'No active students'
    body = 'Add a student, or check On break or Former if someone is hidden.'
  }

  return (
    <div className="px-1 py-10">
      <h2 className="text-[17px] font-semibold tracking-tight text-foreground">{title}</h2>
      <p className="mt-1 text-[13px] text-muted-foreground">{body}</p>
    </div>
  )
}
