import { reddit } from '@devvit/web/server';

export const createPost = async () => {
  return await reddit.submitCustomPost({
    title: 'Shadow Akhara: break their Grip, snatch their weapon, win the bout',
  });
};
