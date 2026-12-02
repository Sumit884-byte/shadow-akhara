// The Unity v2 web build in public/unity-v2. Shared by the splash screen, which downloads it
// in the background, and unity.ts, which runs it. Unity names the files after its build folder.
const BUILD = 'unity-v2/Build/webv2';

export const unityFiles = {
  loader: `${BUILD}.loader.js`,
  // Reddit's Unity guide ships framework.js uncompressed. Only .data and .wasm are gzipped.
  framework: `${BUILD}.framework.js`,
  data: `${BUILD}.data.unityweb`,
  code: `${BUILD}.wasm.unityweb`,
};

/** The large files, biggest first, in the order they are worth downloading early. */
export const unityDownloads = [unityFiles.code, unityFiles.data, unityFiles.framework, unityFiles.loader];
