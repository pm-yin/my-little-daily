import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { watchForUpdates } from './lib/update'

watchForUpdates()

// iPhone home-screen app with the content under the status bar: iOS reports a height that is short
// by the status bar, leaving an empty strip at the bottom. There, use the whole screen's height.
function fitHeight() {
  const standalone = navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches
  const portrait = window.innerHeight >= window.innerWidth
  // 100vh measured on a probe: on iOS it is the full screen when innerHeight comes up short
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;top:0;height:100vh;width:0;visibility:hidden'
  document.body.appendChild(probe)
  const vh = probe.offsetHeight
  probe.remove()
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))
  const h = standalone && portrait && ios
    ? Math.max(window.innerHeight, window.screen.height, vh)
    : window.innerHeight
  document.documentElement.style.setProperty('--root-h', `${h}px`)
}
fitHeight()
window.addEventListener('resize', fitHeight)
window.addEventListener('orientationchange', () => setTimeout(fitHeight, 300))

// holding a picture or button must not pop up the phone's save / copy menu
// (text you type into a box can still be copied)
document.addEventListener('contextmenu', e => {
  if (!e.target.closest?.('input, textarea, [contenteditable="true"]')) e.preventDefault()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
