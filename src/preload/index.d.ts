import type { NightsecondApi } from './index';

declare global {
  interface Window {
    nightsecond: NightsecondApi;
  }
}

export {};
