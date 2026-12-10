'use client'

import { useEffect } from 'react'

type ConsentManagerWindow = Window & { cmp_block_ignorepaths?: string[] }

function configureConsentManager(assistantScriptSrc?: string) {
  const cmpWindow = window as ConsentManagerWindow
  const paths = ['cdn.weatherapi.com/weather/']
  const optimaHost = assistantScriptSrc?.match(
    /^https:\/\/(webchat-api\.optima(?:sys\.es|sit\.com))\/widget\.js(?:[?#]|$)/i,
  )?.[1]

  if (optimaHost) {
    paths.push(`${optimaHost}/`)
  }

  const configuredPaths = cmpWindow.cmp_block_ignorepaths
  const existingPaths = Array.isArray(configuredPaths) ? configuredPaths : []
  cmpWindow.cmp_block_ignorepaths = [...new Set([...existingPaths, ...paths])]
}

async function appendBodyScripts(snippet: string, assistantScriptSrc?: string) {
  const template = document.createElement('template')
  template.innerHTML = snippet

  for (const source of template.content.querySelectorAll('script')) {
    const script = document.createElement('script')
    for (const { name, value } of source.attributes) {
      script.setAttribute(name, value)
    }
    script.textContent = source.textContent
    if (
      script.src.startsWith('https://cdn.consentmanager.net/delivery/autoblocking/') ||
      script.src.startsWith('https://delivery.consentmanager.net/delivery/autoblocking/')
    ) {
      configureConsentManager(assistantScriptSrc)
    }

    const blocking =
      script.hasAttribute('src') &&
      !script.hasAttribute('async') &&
      !script.hasAttribute('defer') &&
      (!script.type || /^(text|application)\/(java|ecma)script$/i.test(script.type)) &&
      !(script.noModule && 'noModule' in HTMLScriptElement.prototype)

    // Keep a synchronous loader ahead of any script that depends on it.
    if (blocking) {
      await new Promise<void>((resolve) => {
        script.addEventListener('load', () => resolve(), { once: true })
        script.addEventListener('error', () => resolve(), { once: true })
        document.body.appendChild(script)
      })
    } else {
      document.body.appendChild(script)
    }
  }
}

export function CustomScripts({
  snippet,
  assistantScriptSrc,
}: {
  snippet: string
  assistantScriptSrc?: string
}) {
  useEffect(() => {
    let idleCallback: number | undefined
    let timer: number | undefined
    const run = () => void appendBodyScripts(snippet, assistantScriptSrc)
    const schedule = () => {
      if (typeof window.requestIdleCallback === 'function') {
        idleCallback = window.requestIdleCallback(run)
      } else {
        timer = window.setTimeout(run, 1)
      }
    }

    // Give React time to hydrate before consent scripts can change the page.
    if (document.readyState === 'complete') {
      schedule()
    } else {
      window.addEventListener('load', schedule, { once: true })
    }

    return () => {
      window.removeEventListener('load', schedule)
      if (idleCallback !== undefined) window.cancelIdleCallback(idleCallback)
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [snippet, assistantScriptSrc])

  return null
}
