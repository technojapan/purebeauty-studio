// MediaPipe Face Landmarker + Selfie Image Segmenter（ブラウザ内ローカル推論・画像は外部送信されません）
window.PureBeauty = window.PureBeauty || {};

(function (PB) {
  const MEDIAPIPE_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const FACE_MODEL_URL =
    'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const SELFIE_MULTICLASS_URL =
    'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
  const SELFIE_MODEL_URL =
    'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
  const HAND_MODEL_URL =
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  let visionModule = null;
  let filesetResolver = null;
  let landmarker = null;
  let segmenter = null;
  let segmenterIsMulticlass = false;
  let handLandmarker = null;
  let initPromise = null;
  let segPromise = null;
  let handPromise = null;

  async function loadVisionBase() {
    if (visionModule && filesetResolver) return { vision: visionModule, filesetResolver };
    visionModule = await import(`${MEDIAPIPE_CDN}/vision_bundle.mjs`);
    filesetResolver = await visionModule.FilesetResolver.forVisionTasks(`${MEDIAPIPE_CDN}/wasm`);
    return { vision: visionModule, filesetResolver };
  }

  async function initFaceDetector() {
    if (landmarker) return landmarker;
    if (initPromise) return initPromise;

    initPromise = (async () => {
      const { vision, filesetResolver: resolver } = await loadVisionBase();
      const create = (delegate) =>
        vision.FaceLandmarker.createFromOptions(resolver, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate },
          runningMode: 'IMAGE',
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        });

      try {
        landmarker = await create('GPU');
      } catch (gpuErr) {
        console.warn('FaceLandmarker GPU failed, fallback to CPU:', gpuErr);
        landmarker = await create('CPU');
      }
      return landmarker;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });

    return initPromise;
  }

  async function initPersonSegmenter() {
    if (segmenter) return segmenter;
    if (segPromise) return segPromise;

    segPromise = (async () => {
      const { vision, filesetResolver: resolver } = await loadVisionBase();
      const create = (modelUrl, delegate) =>
        vision.ImageSegmenter.createFromOptions(resolver, {
          baseOptions: { modelAssetPath: modelUrl, delegate },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });

      // まず 6クラス分離モデル（0:背景, 1:髪, 2:体の肌, 3:顔の肌, 4:服, 5:その他）を優先
      try {
        segmenter = await create(SELFIE_MULTICLASS_URL, 'GPU');
        segmenterIsMulticlass = true;
        return segmenter;
      } catch (e1) {
        try {
          segmenter = await create(SELFIE_MULTICLASS_URL, 'CPU');
          segmenterIsMulticlass = true;
          return segmenter;
        } catch (e2) {
          console.warn('Multiclass segmenter failed, fallback to binary selfie segmenter:', e2);
        }
      }

      // フォールバック：通常の人物/背景セグメンター
      try {
        segmenter = await create(SELFIE_MODEL_URL, 'GPU');
        segmenterIsMulticlass = false;
      } catch (gpuErr) {
        console.warn('ImageSegmenter GPU failed, fallback to CPU:', gpuErr);
        segmenter = await create(SELFIE_MODEL_URL, 'CPU');
        segmenterIsMulticlass = false;
      }
      return segmenter;
    })().catch((err) => {
      segPromise = null;
      throw err;
    });

    return segPromise;
  }

  async function detectFaceLandmarks(imageElement) {
    const detector = await initFaceDetector();
    const result = detector.detect(imageElement);
    if (result && result.faceLandmarks && result.faceLandmarks.length > 0) {
      return result.faceLandmarks[0];
    }
    return null;
  }

  /**
   * 人物・背景・顔の肌・体の肌・服を分離するマスクオブジェクトを返す
   */
  async function segmentPersonMask(imageElement) {
    try {
      const seg = await initPersonSegmenter();
      const result = seg.segment(imageElement);
      if (result && result.confidenceMasks && result.confidenceMasks.length > 0) {
        const masks = result.confidenceMasks;
        if (segmenterIsMulticlass && masks.length >= 5) {
          // 0:背景, 1:髪, 2:体の肌, 3:顔の肌, 4:服, 5:その他
          const w = masks[0].width;
          const h = masks[0].height;
          const bg = new Float32Array(masks[0].getAsFloat32Array());
          const bodySkin = new Float32Array(masks[2].getAsFloat32Array());
          const faceSkin = new Float32Array(masks[3].getAsFloat32Array());
          const clothes = new Float32Array(masks[4].getAsFloat32Array());

          // 人物全体マスク = 1 - 背景確率
          const person = new Float32Array(bg.length);
          for (let i = 0; i < bg.length; i++) {
            person[i] = Math.max(0, Math.min(1, 1 - bg[i]));
          }

          result.close?.();
          return {
            width: w,
            height: h,
            data: person,
            isMulticlass: true,
            faceSkin,
            bodySkin,
            clothes,
          };
        }

        // 2値フォールバック
        const maskObj = masks.length > 1 ? masks[1] : masks[0];
        const copied = new Float32Array(maskObj.getAsFloat32Array());
        const w = maskObj.width;
        const h = maskObj.height;
        result.close?.();
        return { width: w, height: h, data: copied, isMulticlass: false };
      }
      result?.close?.();
    } catch (err) {
      console.warn('Person segmentation unavailable:', err);
    }
    return null;
  }

  async function initHandDetector() {
    if (handLandmarker) return handLandmarker;
    if (handPromise) return handPromise;

    handPromise = (async () => {
      const { vision, filesetResolver: resolver } = await loadVisionBase();
      const create = (delegate) =>
        vision.HandLandmarker.createFromOptions(resolver, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate },
          runningMode: 'IMAGE',
          numHands: 2,
          minHandDetectionConfidence: 0.35,
          minHandPresenceConfidence: 0.35,
        });

      try {
        handLandmarker = await create('GPU');
      } catch (gpuErr) {
        console.warn('HandLandmarker GPU failed, fallback to CPU:', gpuErr);
        handLandmarker = await create('CPU');
      }
      return handLandmarker;
    })().catch((err) => {
      handPromise = null;
      throw err;
    });

    return handPromise;
  }

  /**
   * 手のランドマーク（最大2手、各21点）を検出して配列で返す
   */
  async function detectHandLandmarks(imageElement) {
    try {
      const detector = await initHandDetector();
      const result = detector.detect(imageElement);
      if (result && result.landmarks && result.landmarks.length > 0) {
        return result.landmarks;
      }
    } catch (err) {
      console.warn('Hand detection unavailable:', err);
    }
    return [];
  }

  PB.initFaceDetector = initFaceDetector;
  PB.initPersonSegmenter = initPersonSegmenter;
  PB.initHandDetector = initHandDetector;
  PB.detectFaceLandmarks = detectFaceLandmarks;
  PB.segmentPersonMask = segmentPersonMask;
  PB.detectHandLandmarks = detectHandLandmarks;
})(window.PureBeauty);
