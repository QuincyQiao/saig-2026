// 站点网关保留 Authorization，不转发 Cookie。直接访问仍使用 HttpOnly 会话。
(() => {
  const base = new URL('./', location.href)
  const scoped = base.pathname !== '/'
  const key = 't01.duty.' + base.pathname
  let ticket = ''
  if (scoped) {
    try { ticket = sessionStorage.getItem(key) || '' } catch {}
  }
  function remember(value) {
    if (!scoped) return
    ticket = value || ''
    try {
      if (ticket) sessionStorage.setItem(key, ticket)
      else sessionStorage.removeItem(key)
    } catch {}
  }
  // 保留可读的业务提示。网关错误、字段名和异常堆栈只留在原始响应中。
  function message(value, status) {
    const msg = typeof value === 'string' ? value.trim() : ''
    const prose = msg.replace(/\b(?:AI|JSON|CSV|UTF-8|BOM|PNG|JPEG|Webhook|HTTPS?)\b/gi, '')
    if (msg.length < 164 && /[\u4e00-\u9fff]/.test(msg) && !/[a-z_\\<>]|\d+\s*毫秒|\/\S+\//i.test(prose)) return msg
    if (status === 401) return '登录已失效，请重新登录'
    if (status === 403) return '当前岗位无此操作权限'
    if (status === 409) return '记录已更新，请刷新后重新核对'
    if (status === 429) return '请求较多，请稍后重试'
    return '服务暂时不可用，请检查连接并重试'
  }
  async function request(path, init = {}) {
    const target = new URL(path, base)
    if (target.origin !== base.origin || !target.pathname.startsWith(base.pathname + 'api/'))
      throw Error('请求路径无效')
    const headers = new Headers(init.headers)
    if (ticket) headers.set('Authorization', 'Bearer ' + ticket)
    let res
    try {
      res = await fetch(target, { ...init, headers, redirect: 'error', cache: 'no-store' })
    } catch (error) {
      if (error.name === 'AbortError') throw error
      throw Error('网络连接中断，请检查连接并重试')
    }
    if (res.status === 401 && ticket) remember('')
    if (res.ok && target.pathname.endsWith('/enterprise/logout')) remember('')
    if (res.ok && scoped && target.pathname.endsWith('/enterprise/login')) remember((await res.clone().json()).token)
    return res
  }

  // 原生事件流不支持自定义请求头。代理登录后逐段解析同一条事件流。
  function events(path) {
    if (!ticket) return new EventSource(path)
    const source = new EventTarget()
    const ctrl = new AbortController()
    let retry
    source.close = () => { ctrl.abort(); clearTimeout(retry); source.readyState = 2 }
    async function connect() {
      try {
        const res = await request(path, { signal: ctrl.signal, headers: { Accept: 'text/event-stream' } })
        if ([401, 403].includes(res.status)) {
          source.dispatchEvent(new Event('session_changed'))
          return
        }
        if (!res.ok || !res.headers.get('content-type')?.includes('text/event-stream')) throw Error()
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
        let pending = ''
        while (!ctrl.signal.aborted) {
          const { value, done } = await reader.read()
          if (done) break
          pending += value
          const frames = pending.split(/\r?\n\r?\n/)
          pending = frames.pop()
          for (const frame of frames) {
            const name = /^event:\s*(.+)$/m.exec(frame)?.[1]
            if (name) source.dispatchEvent(new MessageEvent(name, { data: /^data:\s*(.*)$/m.exec(frame)?.[1] || '{}' }))
          }
        }
      } catch {}
      if (!ctrl.signal.aborted) {
        source.dispatchEvent(new Event('error'))
        retry = setTimeout(connect, 1500)
      }
    }
    connect()
    return source
  }

  // 凭据只随请求头传递，绝不放入地址、图片或打印文本中。
  const loaded = new WeakMap()
  async function paint(el) {
    const path = el.dataset.evidence
    if (!path) { loaded.delete(el); return }
    if (loaded.get(el) === path && el.hasAttribute(el.localName === 'image' ? 'href' : 'src')) return
    loaded.set(el, path)
    const attr = el.localName === 'image' ? 'href' : 'src'
    el.removeAttribute(attr)
    try {
      const res = await request(path)
      if (!res.ok) throw Error()
      if (!res.headers.get('content-type')?.startsWith('image/svg+xml')) throw Error()
      const svg = await res.text()
      if (el.isConnected && el.dataset.evidence === path) el.setAttribute(attr, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))
    } catch {
      if (el.dataset.evidence === path) {
        loaded.delete(el)
        el.classList.remove('is-loading')
        el.setAttribute('alt', '合成画面暂时不可用，请重试')
        el.dispatchEvent(new Event('error'))
      }
    }
  }
  if (ticket) {
    const each = (node, fn) => {
      if (node.nodeType !== 1) return
      if (node.hasAttribute('data-evidence')) fn(node)
      node.querySelectorAll('[data-evidence]').forEach(fn)
    }
    new MutationObserver(changes => {
      for (const change of changes) {
        if (change.type === 'attributes') paint(change.target)
        for (const node of change.addedNodes) each(node, paint)
        for (const node of change.removedNodes) each(node, el => {
          if (el.isConnected) return
          loaded.delete(el)
        })
      }
    }).observe(document.documentElement, { childList:true, subtree:true, attributes:true, attributeFilter:['data-evidence'] })
  }
  window.DutyNet = Object.freeze({ request, message, events, attr: (attr = 'src') => ticket ? 'data-evidence' : attr })
})()
