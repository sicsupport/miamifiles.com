import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import SiteBuilder from "./SiteBuilder"

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SiteBuilder />
  </StrictMode>,
)
