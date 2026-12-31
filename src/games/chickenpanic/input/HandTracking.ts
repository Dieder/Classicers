import type { CalibrationData, ControlInput, GestureSnapshot } from '../types';
import {
  GestureRecognizer,
  isPlausibleHandLandmarks,
  type DetectedHandFrame,
  type HandLandmarkPoint,
} from './GestureRecognizer';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

interface MediaPipeLandmarker {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): {
    landmarks?: HandLandmarkPoint[][];
    handedness?: Array<Array<{ score?: number }>>;
  };
  close(): void;
}

export class HandTracking {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private previewCanvas: HTMLCanvasElement | null = null;
  private landmarker: MediaPipeLandmarker | null = null;
  private recognizer = new GestureRecognizer();
  private running = false;
  private lastDetectMs = 0;
  private lastTimestampMs = 0;
  private lastVideoTime = -1;
  private detectErrorCount = 0;
  private latestControl: ControlInput = {
    flapPulse: false,
    flapStrength: 1,
    steer: 0,
    eggPulse: false,
    turboActive: false,
    pausePulse: false,
  };
  private snapshot: GestureSnapshot = {
    enabled: false,
    status: 'off',
    message: 'Keyboard controls ready',
    confidence: 0,
    handsDetected: 0,
    activeGesture: 'none',
    flapRate: 0,
    steerValue: 0,
    fistHold: 0,
    turboHold: 0,
    pauseHold: 0,
    lastWristY: null,
    handDetectedAt: 0,
  };
  private onSnapshot?: (snap: GestureSnapshot) => void;
  private lastSnapshotEmit = 0;
  private onRawHand?: (landmarks: HandLandmarkPoint[]) => void;

  public setOnSnapshot(cb: (snap: GestureSnapshot) => void): void {
    this.onSnapshot = cb;
  }

  public setOnRawHand(cb: ((landmarks: HandLandmarkPoint[]) => void) | undefined): void {
    this.onRawHand = cb;
  }

  public attachPreview(video: HTMLVideoElement | null, canvas: HTMLCanvasElement | null): void {
    this.video = video;
    this.previewCanvas = canvas;
    if (this.video && this.stream) {
      this.video.srcObject = this.stream;
      void this.video.play().catch(() => {});
    }
  }

  public updateConfig(opts: { flapSensitivity: number; steeringSensitivity: number; calibration: CalibrationData }): void {
    this.recognizer.updateConfig(opts);
  }

  public getSnapshot(): GestureSnapshot {
    return this.snapshot;
  }

  public async start(): Promise<boolean> {
    if (this.running) return true;
    this.setStatus('loading', 'Starting camera & hand tracking...');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.setStatus('no-camera', 'Camera unavailable — using keyboard controls');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 480 },
          height: { ideal: 360 },
        },
        audio: false,
      });
      this.stream = stream;

      if (!this.video) {
        const v = document.createElement('video');
        v.playsInline = true;
        v.autoplay = true;
        v.muted = true;
        this.video = v;
      }
      this.video.playsInline = true;
      this.video.muted = true;
      this.video.srcObject = stream;
      await this.video.play();

      // Dynamically load @mediapipe/tasks-vision with WASM pinned to installed version (1.5.0)
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm',
      );
      const isMobile =
        typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
      const modelAssetPath =
        'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

      const createWithDelegate = async (delegate: 'CPU' | 'GPU') =>
        vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.62,
          minHandPresenceConfidence: 0.6,
          minTrackingConfidence: 0.55,
        });

      let landmarker: unknown;
      if (isMobile) {
        // CPU WASM delegate is significantly more reliable across mobile WebViews & iOS Safari
        landmarker = await createWithDelegate('CPU');
      } else {
        try {
          landmarker = await createWithDelegate('GPU');
        } catch {
          landmarker = await createWithDelegate('CPU');
        }
      }

      this.landmarker = landmarker as MediaPipeLandmarker;
      this.running = true;
      this.lastDetectMs = 0;
      this.lastTimestampMs = 0;
      this.lastVideoTime = -1;
      this.detectErrorCount = 0;
      this.recognizer.reset();
      this.snapshot.enabled = true;
      this.setStatus('ready', 'Hand tracking active — show your hand to the camera');
      return true;
    } catch (err) {
      this.cleanupStream();
      const name = err instanceof Error ? err.name : '';
      const messageText = err instanceof Error ? err.message : '';
      let msg = 'Hand model unavailable — keyboard fallback active';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /permission|denied|notallowed/i.test(messageText)) {
        msg = 'Camera permission denied — allow Camera in browser site settings and try again';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        msg = 'No webcam found — using keyboard controls';
      }
      this.setStatus('no-camera', msg);
      return false;
    }
  }

  private cleanupStream(): void {
    this.running = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore close error
      }
      this.landmarker = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    this.snapshot.enabled = false;
  }

  public stop(): void {
    this.running = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore close error
      }
      this.landmarker = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    this.snapshot.enabled = false;
    this.setStatus('off', 'Keyboard controls ready');
  }

  public poll(nowMs: number): ControlInput {
    const empty: ControlInput = {
      flapPulse: false,
      flapStrength: 1,
      steer: 0,
      eggPulse: false,
      turboActive: false,
      pausePulse: false,
    };
    if (
      !this.running ||
      !this.landmarker ||
      !this.video ||
      this.video.readyState < 2 ||
      this.video.videoWidth === 0 ||
      this.video.videoHeight === 0
    ) {
      return empty;
    }

    // Throttle hand detection (~18-20 Hz) and only process genuinely new video frames
    if (nowMs - this.lastDetectMs >= 48 && this.video.currentTime !== this.lastVideoTime) {
      const dt = this.lastDetectMs > 0 ? Math.min(0.2, (nowMs - this.lastDetectMs) / 1000) : 0.05;
      this.lastDetectMs = nowMs;
      this.lastVideoTime = this.video.currentTime;
      // MediaPipe requires strictly increasing timestamps
      const ts = Math.max(this.lastTimestampMs + 1, Math.floor(nowMs));
      this.lastTimestampMs = ts;

      try {
        const res = this.landmarker.detectForVideo(this.video, ts);
        this.detectErrorCount = 0;
        const rawAll = res.landmarks ?? [];
        const rawHands: HandLandmarkPoint[][] = [];
        const frames: DetectedHandFrame[] = [];

        for (let i = 0; i < rawAll.length; i++) {
          const lm = rawAll[i];
          const score = res.handedness?.[i]?.[0]?.score ?? 0;
          if (score < 0.58 || !isPlausibleHandLandmarks(lm)) continue;
          rawHands.push(lm);
          frames.push({ landmarks: lm, confidence: score });
        }

        if (rawHands[0] && this.onRawHand) {
          this.onRawHand(rawHands[0]);
        }

        const out = this.recognizer.processFrame(frames, dt, nowMs / 1000);
        this.latestControl = out.control;
        this.snapshot = {
          ...this.snapshot,
          ...out.snapshot,
          message: frames.length > 0 ? 'Hand detected — flap to fly!' : 'Camera on — move your hand into frame',
          handDetectedAt: frames.length > 0 ? nowMs : this.snapshot.handDetectedAt,
        };

        this.drawPreview(rawHands);
      } catch (err) {
        this.detectErrorCount += 1;
        this.drawPreview([]);
        if (this.detectErrorCount === 5) {
          const reason = err instanceof Error ? err.message : 'detection error';
          this.setStatus('error', `Hand tracking issue: ${reason}`);
        }
      }

      if (nowMs - this.lastSnapshotEmit > 120) {
        this.lastSnapshotEmit = nowMs;
        this.onSnapshot?.(this.snapshot);
      }
    }

    const result = { ...this.latestControl };
    // Consume one-shot pulses immediately
    this.latestControl.flapPulse = false;
    this.latestControl.eggPulse = false;
    this.latestControl.pausePulse = false;
    return result;
  }

  private drawPreview(hands: HandLandmarkPoint[][]): void {
    const canvas = this.previewCanvas;
    const video = this.video;
    if (!canvas || !video || video.videoWidth === 0 || video.videoHeight === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const vw = video.videoWidth;
    const vh = video.videoHeight;

    // Preserve aspect ratio (cover crop) so portrait phone video isn't stretched
    const scale = Math.max(w / vw, h / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const ox = (w - dw) * 0.5;
    const oy = (h - dh) * 0.5;

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    // Mirror horizontally for intuitive preview
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, ox, oy, dw, dh);

    // Draw landmark skeleton aligned to the cropped/scaled video
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#facc15';
    ctx.fillStyle = '#38bdf8';
    for (const lm of hands) {
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = lm[a];
        const pb = lm[b];
        if (!pa || !pb) continue;
        ctx.moveTo(ox + pa.x * dw, oy + pa.y * dh);
        ctx.lineTo(ox + pb.x * dw, oy + pb.y * dh);
      }
      ctx.stroke();

      for (const pt of lm) {
        ctx.beginPath();
        ctx.arc(ox + pt.x * dw, oy + pt.y * dh, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private setStatus(status: GestureSnapshot['status'], message: string): void {
    this.snapshot = { ...this.snapshot, status, message };
    this.onSnapshot?.(this.snapshot);
  }
}
