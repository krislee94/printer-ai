import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { StoreProvider } from './store';
import { AtelierProvider } from './atelier/store';
import './styles/base.css';
import './styles/global.css';
import './styles/packaging.css';
import './styles/customer.css';
import './styles/office.css';
import './styles/responsive.css';
import './styles/darkroom.css';
import './styles/product-console.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StoreProvider>
      <AtelierProvider>
        <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <App />
        </HashRouter>
      </AtelierProvider>
    </StoreProvider>
  </React.StrictMode>,
);
