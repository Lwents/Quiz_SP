import 'katex/dist/katex.min.css';
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { reloadForStaleChunk } from './shared/components/chunkRecovery'

// When a new Cloudflare Pages deploy replaces hashed JS/CSS chunks while a tab is open,
// reload cleanly instead of crashing into a blank white screen.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  reloadForStaleChunk();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
