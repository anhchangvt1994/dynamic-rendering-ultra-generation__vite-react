/** Settles like `work`, or rejects with code 'deadline' once `ms` have passed. The caller cancels the work itself. */
export function withDeadline(work, ms) {
  let timer
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(Error('Took too long'), { code: 'deadline' })), ms)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}
