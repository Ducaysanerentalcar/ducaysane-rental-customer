
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: '' };
  }

  static getDerivedStateFromError(error) {
    return { error: error.message || String(error) };
  }

  componentDidCatch(error) {
    console.error('App Error:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{
          padding: 25,
          color: '#b42318',
          background: '#fff',
          minHeight: '100vh',
          fontFamily: 'Arial'
        }}>
          <h2>Ducaysane App Error</h2>
          <p>Qalad ayaa dhacay:</p>
          <pre style={{ whiteSpace: 'pre-wrap' }}>
            {this.state.error}
          </pre>
        </div>
      );
    }

    return this.props.children;
  }
}

window.addEventListener('error', (event) => {
  document.body.innerHTML = `
    <div style="padding:25px;color:#b42318;font-family:Arial">
      <h2>JavaScript Error</h2>
      <pre>${String(event.message)}</pre>
    </div>
  `;
});

window.addEventListener('unhandledrejection', (event) => {
  document.body.innerHTML = `
    <div style="padding:25px;color:#b42318;font-family:Arial">
      <h2>Application Error</h2>
      <pre>${String(event.reason?.message || event.reason)}</pre>
    </div>
  `;
});

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
