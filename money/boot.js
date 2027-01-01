function retryOpening() {
  const status = document.getElementById('boot')
  if (status.hidden) return
  const retry = document.createElement('button')
  retry.textContent = 'Try again'
  retry.onclick = () => location.reload()
  status.replaceChildren('Check your connection to load the reader. ',retry)
}
setTimeout(retryOpening, 12000)
