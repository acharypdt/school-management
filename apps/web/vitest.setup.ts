import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Testing Library ka auto-cleanup sirf `globals: true` par register hota hai;
// hum explicitly import karte hain, isliye cleanup khud karna padta hai.
afterEach(() => {
  cleanup();
});
