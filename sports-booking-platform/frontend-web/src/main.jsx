import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { sessionMemory } from './api/session.js';
import { request, isDemo } from './api/client';
import { demoUser } from './api/demo';
import App from './App';
import './App.css';

if (import.meta.env.MODE === 'android') {
  document.documentElement.classList.add('android');
  import('./Android.css');
}

const root = createRoot(document.getElementById('root'));
async function start() {
  try {
    await sessionMemory.restore(request, isDemo && demoUser);
  } catch {
    root.render(<main className="container page-body" role="alert">
      <p>Chưa thể kết nối để khôi phục phiên đăng nhập.</p>
      <button className="button primary" onClick={start}>Thử lại</button>
      <button className="button secondary" onClick={() => { sessionMemory.save(null); start(); }}>Tiếp tục với tư cách khách</button>
    </main>);
    return;
  }
  root.render(<React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>);
}
start();
