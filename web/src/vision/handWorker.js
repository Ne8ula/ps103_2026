// MediaPipe Hand Landmarker off the main thread: the same model and thresholds the pipeline runs on the
// tutorial video. Frames arrive as bitmaps and never leave this device.
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

const round = (v) => Math.round(v * 1e5) / 1e5;
let tracker;

/** A "GPU" that is really software (SwiftShader, llvmpipe) is several times slower than the CPU path. */
function hasRealGpu() {
  try {
    const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return !/swiftshader|llvmpipe|software/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
  } catch { return false; }
}

async function init(assets) {
  const fileset = await FilesetResolver.forVisionTasks(`${assets}wasm`, true);
  const create = (delegate) => HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: `${assets}hand_landmarker.task`, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  if (hasRealGpu()) {
    try { tracker = await create('GPU'); return 'GPU'; } catch { /* fall back */ }
  }
  tracker = await create('CPU');
  return 'CPU';
}

/** Detections in the API's shape (unmirrored camera coordinates). */
function detect(bitmap, time) {
  const result = tracker.detectForVideo(bitmap, time);
  const labels = result.handedness || result.handednesses || [];
  return result.landmarks.map((points, i) => ({
    handedness: labels[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right',
    score: round(labels[i]?.[0]?.score ?? 0),
    landmarks: points.map((p) => [round(p.x), round(p.y), round(p.z)]),
  }));
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      self.postMessage({ type: 'ready', delegate: await init(data.assets) });
    } else if (data.type === 'frame') {
      const hands = detect(data.bitmap, data.time);
      data.bitmap.close();
      self.postMessage({ type: 'hands', hands, time: data.time });
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error?.message || error) });
  }
};
