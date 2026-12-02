// Makes the Unity v2 loader work inside a Reddit post.
//
// Reddit's webviews only allow scripts from their own domain ("script-src 'self' webview.devvit.net ..."), so a
// script loaded from a blob: URL is blocked. Unity's loader downloads framework.js and runs it from a blob: URL.
// When that is blocked, Unity logs an error but never finishes or fails, so the game sits on "Starting…".
// Reddit's own Unity template edits the loader in the same way: framework.js runs straight from its file.
//
// Runs before every build, and does nothing if the loader is already patched. A new Unity build replaces the
// loader, which is why this isn't a one-off edit.
import { readFileSync, writeFileSync } from 'node:fs';

const LOADER = new URL('../public/unity-v2/Build/webv2.loader.js', import.meta.url);
const BLOB_FRAMEWORK = 'var s=URL.createObjectURL(new Blob([e],{type:"application/javascript"}));';
const DIRECT_FRAMEWORK = 'var s=b.frameworkUrl;';

const loader = readFileSync(LOADER, 'utf8');
const count = loader.split(BLOB_FRAMEWORK).length - 1;
if (count === 1) {
  writeFileSync(LOADER, loader.replace(BLOB_FRAMEWORK, DIRECT_FRAMEWORK));
  console.log('Patched the Unity loader to run framework.js from its file, as Reddit requires.');
} else if (loader.includes(DIRECT_FRAMEWORK)) {
  console.log('The Unity loader is already patched for Reddit.');
} else {
  // A different Unity version may write this differently. Failing the build is better than shipping a game
  // that never starts on Reddit.
  console.error(
    `Could not patch ${LOADER.pathname}: expected the framework blob line once, found it ${count} times. ` +
      'Find where the loader turns framework.js into a blob: URL and load it from b.frameworkUrl instead.'
  );
  process.exit(1);
}
