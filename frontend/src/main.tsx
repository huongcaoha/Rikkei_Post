import React from 'react';
import ReactDOM from 'react-dom/client';
import { ConfigProvider } from 'antd';
import App from './App';
import { attemptChunkReloadOnce } from './utils/lazyWithRetry';
import './index.css';
import 'leaflet/dist/leaflet.css';

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  attemptChunkReloadOnce();
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#e02424', // Rikkei Post brand red
          borderRadius: 8,
          fontFamily: 'Inter, sans-serif',
        },
      }}
    >
      <App />
    </ConfigProvider>
  </React.StrictMode>
);
