// Tiny pub/sub so any component can show a toast without prop drilling.
const listeners = new Set();

export const toast = (message, type = 'ok') =>
  listeners.forEach((fn) => fn({ id: Math.random(), message, type }));

export const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
