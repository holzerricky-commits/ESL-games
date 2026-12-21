import { describe, expect, it } from 'vitest'
import { homeworkFileLocation, homeworkSubmissionDir } from '@/lib/local-data/homework-files-disk-server'

describe('homework file paths', () => {
  it('keeps a file under the assignment and submission', () => {
    const location = homeworkFileLocation('stu_a', 'hwa_class-14', 'hws_abcdefgh', 'hwf_abcdefgh', '.jpg')
    expect(location?.filePath.replaceAll('\\', '/')).toContain(
      'student-work/stu_a/homework/submitted/hwa_class-14/hws_abcdefgh/hwf_abcdefgh.jpg',
    )
  })

  it('rejects a path that leaves student-work', () => {
    expect(homeworkSubmissionDir('stu_a', 'hwa_..', 'hws_abcdefgh')).toBeNull()
    expect(homeworkSubmissionDir('../stu_a', 'hwa_class-14', 'hws_abcdefgh')).toBeNull()
    expect(homeworkFileLocation('stu_a', 'hwa_class-14', 'hws_abcdefgh', 'hwf_abcdefgh', '.exe')).toBeNull()
  })
})
