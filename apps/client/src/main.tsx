import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { AuthBootstrap } from './features/auth/AuthBootstrap';
import { store } from './store';
import { queryClient } from './lib/queryClient';
import { applyAppearance, loadAppearance } from './lib/appearance';
import './index.css';

// Apply the saved palette and mode before the first paint, so the page does not flash.
applyAppearance(loadAppearance());

// Scrolling the mouse wheel over a focused number box must not change its value.
document.addEventListener(
  'wheel',
  () => {
    const el = document.activeElement;
    if (el instanceof HTMLInputElement && el.type === 'number') el.blur();
  },
  { passive: true },
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthBootstrap>
            <App />
          </AuthBootstrap>
        </BrowserRouter>
      </QueryClientProvider>
    </Provider>
  </StrictMode>,
);
