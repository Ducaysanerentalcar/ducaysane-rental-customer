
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
          minHeight: '100vh'
        }}>
          <h2>Ducaysane App Error</h2>
          <pre>{this.state.error}</pre>
        </div>
      );
    }

    return this.props.children;
  }
}

window.addEventListener('error', (event) => {
  document.body.innerText =
    'JavaScript Error: ' + event.message;
});

window.addEventListener('unhandledrejection', (event) => {
  document.body.innerText =
    'Application Error: ' +
    (event.reason?.message || String(event.reason));
});

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
