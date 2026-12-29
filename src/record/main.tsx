import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/jost'
import { Record } from './Record'
import '../index.css'
import '../spacecraft/spacecraft.css'
import './record.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Record />
  </StrictMode>,
)
