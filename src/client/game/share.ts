import { showToast } from '@devvit/web/client';

export const copyResult = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Result copied. Paste it in the comments!');
  } catch {
    showToast('Could not copy the result.');
  }
};
