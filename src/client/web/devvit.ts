/**
 * Replaces `@devvit/web/client` in the web version, which runs outside Reddit.
 * See vite.web.config.ts.
 */
export const context: { userId?: string } = {};

const TOAST_MS = 2500;

export const showToast = (text: string) => {
  const toast = document.createElement('div');
  toast.className = 'web-toast';
  toast.setAttribute('role', 'status');
  toast.textContent = text;
  document.body.append(toast);
  window.setTimeout(() => toast.remove(), TOAST_MS);
};
