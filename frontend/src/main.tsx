import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App.tsx'
import PwaRuntime from './app/PwaRuntime.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <>
      <App />
      <PwaRuntime />
    </>
  </StrictMode>,
)
