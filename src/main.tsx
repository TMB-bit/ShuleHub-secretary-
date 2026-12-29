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

type ErrorBoundaryState = {
  hasError: boolean
  errorMessage: string
  componentStack: string
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    componentStack: '',
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unknown React runtime error',
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    const componentStack = info.componentStack || ''
    console.error('Secretary portal runtime error:', error, info)
    this.setState({
      errorMessage: `${error?.name || 'Error'}: ${error?.message || 'Unknown error'}`,
      componentStack,
    })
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
            <pre
              hidden
              data-runtime-error={this.state.errorMessage}
              data-component-stack={this.state.componentStack}
            />
            <button
              type="button"
              onClick={() => window.location.replace(`${window.location.pathname}?fresh=${Date.now()}`)}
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

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('ShuleHub startup failed: #root element is missing from index.html')
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
)
