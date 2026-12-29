import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .then((registration) => {
        registration.update().catch((error) => {
          console.warn('PWA update check failed:', error)
        })
      })
      .catch((error) => {
        console.error('PWA service worker registration failed:', error)
      })
  })
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Secretary portal runtime error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          style={{
            minHeight: '100vh',
            display: 'grid',
            placeItems: 'center',
            padding: 24,
            background: '#071426',
            color: '#fff',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <section style={{ width: '100%', maxWidth: 520, textAlign: 'center' }}>
            <p style={{ color: '#67e8f9', fontWeight: 700 }}>ShuleHub Secretary</p>
            <h1 style={{ fontSize: 24, margin: '12px 0' }}>Imeshindikana kufungua ukurasa</h1>
            <p style={{ color: '#cbd5e1', lineHeight: 1.6 }}>
              Hitilafu imetokea wakati mfumo unaanza. Pakia ukurasa upya; tatizo likiendelea,
              wasiliana na msimamizi wa mfumo.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                marginTop: 20,
                border: 0,
                borderRadius: 12,
                padding: '12px 20px',
                background: '#0891b2',
                color: '#fff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Pakia ukurasa upya
            </button>
          </section>
        </main>
      )
    }
    return this.props.children
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
)