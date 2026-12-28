;(() => {
  if (window.__doopCapture) return

  /* Properties a child takes from its parent unless told otherwise. */
  const INHERITED =
    /^(-webkit-|color$|color-scheme|accent-color|caret-color|font|line-height|letter-spacing|word-|text-(?!decoration|overflow)|white-space|overflow-wrap|direction|visibility|cursor|list-style|quotes|border-(collapse|spacing)|caption-side|empty-cells|hyphen|tab-size|orphans|widows|fill|stroke|paint-order|clip-rule|marker|pointer-events|image-rendering|writing-mode|ruby-|math-|dominant-baseline|shape-rendering|color-(interpolation|rendering)|interpolate-size|speak|print-color-adjust|scrollbar-color)/
  /* Every one of these restates a physical property (width, margin-top…). */
  const LOGICAL = /(^|-)(inline|block)(-|$)/

  /* What elements look like with no page styles, read in an empty frame.
     Writing out all ~400 computed properties of every element put ordinary
     pages past the 3 MB a capture may weigh. */
  const createBaseline = () => {
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden'
    document.documentElement.append(frame)
    const view = frame.contentWindow
    const doc = frame.contentDocument
    if (!view || !doc?.body) {
      frame.remove()
      return null
    }
    const known = new Map()
    const of = (tag, namespace) => {
      const key = `${namespace || ''} ${tag}`
      if (!known.has(key)) {
        const sample = namespace ? doc.createElementNS(namespace, tag) : doc.createElement(tag)
        doc.body.append(sample)
        const computed = view.getComputedStyle(sample)
        known.set(key, new Map([...computed].map((prop) => [prop, computed.getPropertyValue(prop)])))
        sample.remove()
      }
      return known.get(key)
    }
    return { of, remove: () => frame.remove() }
  }

  /* Whether the element looks the same with this declaration left out. When
     in doubt the answer is no: a longer capture beats a wrong one. */
  const isImplied = (prop, value, source, computed, parentStyle, baseline) => {
    if (LOGICAL.test(prop)) return true
    if (prop === 'd' && source.hasAttribute('d')) return true
    if (prop === 'transform-origin')
      return ['transform', 'rotate', 'scale'].every((name) => /^(none)?$/.test(computed.getPropertyValue(name)))
    if (prop === 'perspective-origin') return computed.getPropertyValue('perspective') === 'none'
    /* the value read back is not the initial one: a line of no style reads as
       0 wide but turns 3px once it has one, and an automatic size reads as
       the size it came to */
    const line = /^(border-(?:top|right|bottom|left)|outline|column-rule)-width$/.exec(prop)
    if (line) return computed.getPropertyValue(`${line[1]}-style`) === 'none'
    if (/^(min-)?(width|height)$/.test(prop)) return value === 'auto'
    if (!baseline || !parentStyle) return false
    const plain = baseline.of('div').get(prop)
    const byTag = baseline.of(source.localName, source.namespaceURI).get(prop)
    /* the browser styles this tag itself, often relative to the font size */
    if (plain === undefined || byTag !== plain) return false
    if (INHERITED.test(prop)) return value === parentStyle.get(prop)
    /* these follow the element's own text colour */
    if (prop.endsWith('-color') && prop !== 'background-color') return value === computed.getPropertyValue('color')
    return value === plain
  }

  window.__doopCapture = (mode) => {
    window.__doopCaptureCleanup?.()
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none'
    const shadow = host.attachShadow({ mode: 'closed' })
    shadow.innerHTML =
      '<style>*{box-sizing:border-box}.box{position:fixed;border:2px solid #0177d3;background:#0177d312;pointer-events:none}.bar{position:fixed;top:16px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:14px;max-width:calc(100vw - 32px);padding:12px 16px;background:#fdfdfd;color:#111;border-radius:10px;font:12px "Helvetica Neue",Helvetica,Arial,sans-serif;pointer-events:auto;box-shadow:0 12px 40px -10px #0003,0 0 0 1px #0000000f}button{margin-left:12px;padding:8px 12px;border:0;border-radius:6px;background:#191919;color:white;font:inherit;cursor:pointer}button:hover{background:#333}button:focus-visible{outline:2px solid #0177d3;outline-offset:3px}.brand{font-weight:600;border-right:1px solid #dcdcdc;padding-right:14px;white-space:nowrap}.close{background:#f0f0f0;color:#555}.close:hover{background:#e5e5e5}</style><div class="box"></div><div class="bar"><div class="brand">Doop Capture</div><span role="status" aria-live="polite"></span><button class="close" aria-label="Close capture">Close</button></div>'
    document.documentElement.append(host)
    const label = shadow.querySelector('span')
    const box = shadow.querySelector('.box')
    let selected
    const cleanup = () => {
      host.remove()
      document.removeEventListener('pointermove', move, true)
      document.removeEventListener('click', click, true)
      document.removeEventListener('keydown', key, true)
    }
    window.__doopCaptureCleanup = cleanup
    shadow.querySelector('button').onclick = cleanup
    const move = (event) => {
      if (event.target === host) return
      selected = event.target
      const rect = selected.getBoundingClientRect()
      box.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`
    }
    const key = (event) => {
      if (event.key === 'Escape') cleanup()
    }
    const capture = async (root) => {
      document.removeEventListener('pointermove', move, true)
      document.removeEventListener('click', click, true)
      box.style.display = 'none'
      label.textContent = 'Preparing HTML…'
      try {
        const rect = root.getBoundingClientRect()
        const width = Math.max(1, Math.ceil(mode === 'page' ? document.documentElement.clientWidth : rect.width))
        const height = Math.max(1, Math.ceil(mode === 'page' ? document.documentElement.scrollHeight : rect.height))
        if (!Number.isInteger(width) || !Number.isInteger(height) || width > 30000 || height > 100000)
          throw new Error('Capture dimensions are too large. Select a smaller section.')
        const baseline = createBaseline()
        let count = 0
        const forbidden = /^(SCRIPT|STYLE|LINK|META|BASE|IFRAME|OBJECT|EMBED|NOSCRIPT|TEMPLATE|AUDIO|VIDEO)$/
        const copy = (source, parentStyle) => {
          if (source.nodeType === Node.TEXT_NODE) return document.createTextNode(source.textContent)
          if (!(source instanceof Element) || source === host || forbidden.test(source.tagName)) return null
          if (++count > 12000) throw new Error('Page is too complex. Capture a smaller section.')
          const computed = getComputedStyle(source)
          if (computed.display === 'none') return null
          const target = source.cloneNode(false)
          for (const attr of [...target.attributes]) {
            if (
              ![
                'class',
                'id',
                'alt',
                'title',
                'viewBox',
                'd',
                'fill',
                'stroke',
                'xmlns',
                'width',
                'height',
                'cx',
                'cy',
                'r',
                'x',
                'y',
                'points',
                'transform',
                'role',
                'type',
              ].includes(attr.name)
            )
              target.removeAttribute(attr.name)
          }
          const style = target.style
          const own = new Map()
          for (const prop of computed) {
            /* computed values already have the variables filled in */
            if (prop.startsWith('--')) continue
            if (
              [
                '-webkit-user-modify',
                'user-modify',
                '-moz-user-modify',
                'user-select',
                '-webkit-user-select',
                '-moz-user-select',
              ].includes(prop)
            )
              continue
            const value = computed.getPropertyValue(prop)
            own.set(prop, value)
            if (!isImplied(prop, value, source, computed, parentStyle, baseline)) style.setProperty(prop, value)
          }
          style.setProperty('animation', 'none')
          style.setProperty('transition', 'none')
          if (computed.position === 'sticky' || computed.position === 'fixed') style.position = 'absolute'
          if (source instanceof HTMLImageElement) {
            target.src = source.currentSrc || source.src
            target.loading = 'eager'
          }
          if (source instanceof HTMLInputElement || source instanceof HTMLTextAreaElement) {
            target.value = ''
            target.removeAttribute('value')
            if (target instanceof HTMLInputElement) {
              target.checked = false
              target.indeterminate = false
            }
            target.textContent = ''
          } else
            for (const child of source.childNodes) {
              const cloned = copy(child, own)
              if (cloned) target.append(cloned)
            }
          return target
        }
        const clone = copy(root, baseline?.of('div'))
        baseline?.remove()
        if (!clone) throw new Error('This section cannot be captured.')
        clone.style.margin = '0'
        clone.style.position = 'relative'
        clone.style.inset = 'auto'
        const doc = document.implementation.createHTMLDocument(document.title)
        doc.body.style.cssText = 'margin:0'
        if (clone.tagName === 'BODY') doc.body.replaceWith(clone)
        else doc.body.append(clone)
        const html = '<!doctype html>' + doc.documentElement.outerHTML
        if (new TextEncoder().encode(html).length > 3000000)
          throw new Error('Capture exceeds 3 MB. Select a smaller section.')
        const payload =
          'DOOP_CAPTURE_V1\n' + JSON.stringify({ name: document.title || 'Website capture', width, height, html })
        // A visible copy button provides a fresh gesture after capture and keeps failure recoverable.
        label.textContent = 'Ready. '
        const button = document.createElement('button')
        button.textContent = 'Copy to Doop'
        label.append(button)
        button.onclick = async () => {
          try {
            await navigator.clipboard.writeText(payload)
            label.textContent = 'Copied! Paste into your Doop canvas.'
          } catch {
            label.textContent = 'Clipboard denied. Keep this tab focused and capture again.'
          }
        }
      } catch (error) {
        label.textContent = error.message
      }
    }
    const click = (event) => {
      if (event.target === host || !selected) return
      event.preventDefault()
      event.stopImmediatePropagation()
      void capture(selected)
    }
    document.addEventListener('keydown', key, true)
    if (mode === 'page') void capture(document.body)
    else {
      label.textContent = 'Click a section to capture · Esc to cancel'
      document.addEventListener('pointermove', move, true)
      document.addEventListener('click', click, true)
    }
  }
})()
