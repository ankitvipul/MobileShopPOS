import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import './index.css';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { DatabaseProvider } from './contexts/DatabaseContext';
import { initPlatformBridge } from './platform/initPlatformBridge';

const root = ReactDOM.createRoot(document.getElementById('root'));

async function bootstrap() {
  try {
    await initPlatformBridge();
  } catch (err) {
    console.error('[Bootstrap] Platform bridge init failed:', err);
  }

  root.render(
    <HashRouter>
      <DatabaseProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </DatabaseProvider>
    </HashRouter>
  );
}

bootstrap();
