import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/jost'
import { Spacecraft } from './Spacecraft'
import '../index.css'
import './spacecraft.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Spacecraft />
  </StrictMode>,
)
