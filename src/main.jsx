import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { watchForUpdates } from './lib/update'

watchForUpdates()

// iPhone home-screen app: see #root in index.css
if (navigator.standalone) document.documentElement.classList.add('ios-app')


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
