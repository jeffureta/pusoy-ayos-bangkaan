import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { PhoneApp } from './phone/PhoneApp.js';
import { TvApp } from './tv/TvApp.js';

export const App: React.FC = () => {
  const pathname = window.location.pathname;
  return (
    <ErrorBoundary>
      {pathname.startsWith('/play') ? <PhoneApp /> : <TvApp />}
    </ErrorBoundary>
  );
};
