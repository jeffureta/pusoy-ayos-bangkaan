import React from 'react';
import { PhoneApp } from './phone/PhoneApp.js';
import { TvApp } from './tv/TvApp.js';

export const App: React.FC = () => {
  const pathname = window.location.pathname;
  if (pathname.startsWith('/play')) {
    return <PhoneApp />;
  }
  return <TvApp />;
};
