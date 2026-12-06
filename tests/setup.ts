import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

if (typeof URL.createObjectURL !== 'function') {
  URL.createObjectURL = () => 'blob:test-mock-url';
}
if (typeof URL.revokeObjectURL !== 'function') {
  URL.revokeObjectURL = () => {};
}
