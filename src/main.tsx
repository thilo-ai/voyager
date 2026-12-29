import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/jost'
import { App } from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Depth in the opening for browsers without scroll-driven animations; see `lag` in index.css.
if (!CSS.supports('animation-timeline: scroll()')) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const lag = () => {
    const record = document.querySelector<HTMLElement>('.record')
    if (!record) return
    const style = getComputedStyle(record)
    const way = Math.min(scrollY, 2 * innerHeight) * Number(style.getPropertyValue('--lag'))
    record.style.translate = calm.matches ? '' : `0 calc(var(--rest) + ${way.toFixed(1)}px)`
  }
  addEventListener('scroll', lag, { passive: true })
  calm.addEventListener('change', lag)
}
