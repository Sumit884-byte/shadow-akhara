import { showToast } from '@devvit/web/client';
import { hasServer } from './platform';

export const copyResult = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    showToast(
      hasServer ? 'Result copied. Paste it in the comments!' : 'Result copied.'
    );
  } catch {
    showToast('Could not copy the result.');
  }
};
