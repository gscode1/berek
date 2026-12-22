// The part of the SDK that milestone 0 needs. Runs inside the game's sandbox.
window.berek = (() => {
  const { files, version, probe } = window.__berek
  const urls = {}
  const send = message => parent.postMessage(message, '*')
  const callbacks = { pause: [], resume: [] }

  function asset(name) {
    if (!urls[name]) {
      const { type, data } = files[name]
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
      urls[name] = URL.createObjectURL(new Blob([bytes], { type }))
    }
    return urls[name]
  }

  const connect = () => new Promise(done => {
    addEventListener('message', event => {
      if (event.source !== parent) return
      const { type, ...data } = event.data ?? {}
      if (type === 'connected') done(data)
      callbacks[type]?.forEach(callback => callback())
    })
    send({ type: 'connect' })
  })

  return {
    version, probe, asset, connect,
    save: data => send({ type: 'save', data }),
    report: results => send({ type: 'report', results }),
    onPause: callback => callbacks.pause.push(callback),
    onResume: callback => callbacks.resume.push(callback),
  }
})()
