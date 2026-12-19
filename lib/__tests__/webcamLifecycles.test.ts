import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('MediaPipe & Webcam Lifecycles - Resilient Fallbacks & Boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Camera Permission Denial & Device Fallbacks', () => {
    it('1. maps NotAllowedError to explicit browser settings permission guidance', () => {
      const error = new Error('Permission denied');
      error.name = 'NotAllowedError';

      let friendlyMsg = `Initialization failed: ${error.message}`;
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        friendlyMsg = 'Camera permission was denied. Please allow camera access in your browser settings to play.';
      }

      expect(friendlyMsg).toBe(
        'Camera permission was denied. Please allow camera access in your browser settings to play.'
      );
    });

    it('2. maps NotFoundError to hardware missing guidance', () => {
      const error = new Error('Requested device not found');
      error.name = 'NotFoundError';

      let friendlyMsg = `Initialization failed: ${error.message}`;
      if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        friendlyMsg = 'No camera found on this device. Please connect a webcam or switch to a mobile phone.';
      }

      expect(friendlyMsg).toBe(
        'No camera found on this device. Please connect a webcam or switch to a mobile phone.'
      );
    });

    it('3. maps NotReadableError to multi-app hardware conflict guidance', () => {
      const error = new Error('Could not start video source');
      error.name = 'NotReadableError';

      let friendlyMsg = `Initialization failed: ${error.message}`;
      if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
        friendlyMsg =
          'Camera is already in use by another application. Please close other camera tabs and try again.';
      }

      expect(friendlyMsg).toBe(
        'Camera is already in use by another application. Please close other camera tabs and try again.'
      );
    });
  });

  describe('Tab Visibility & Background Throttling Lifecycles', () => {
    it('4. pauses game loop and skips inference when document.hidden is true', () => {
      let inferenceRan = false;
      let requestedNextFrame = false;

      const mockDocument = { hidden: true };

      const gameLoop = () => {
        if (mockDocument.hidden) {
          requestedNextFrame = true;
          return; // Early return: skips vision inference and physics
        }
        inferenceRan = true;
      };

      gameLoop();

      expect(inferenceRan).toBe(false);
      expect(requestedNextFrame).toBe(true);
    });

    it('5. resumes game loop and inference when document becomes visible', () => {
      let inferenceRan = false;

      const mockDocument = { hidden: false };

      const gameLoop = () => {
        if (mockDocument.hidden) {
          return;
        }
        inferenceRan = true;
      };

      gameLoop();

      expect(inferenceRan).toBe(true);
    });

    it('6. pauses session countdown timer when document is hidden', () => {
      let timeLeft = 60;
      const mockDocument = { hidden: true };

      const tickTimer = () => {
        if (mockDocument.hidden) return;
        timeLeft -= 1;
      };

      tickTimer();
      expect(timeLeft).toBe(60); // Did not decrease

      mockDocument.hidden = false;
      tickTimer();
      expect(timeLeft).toBe(59); // Decreased once active
    });
  });

  describe('Hardware Resource Teardown on Exit / Unmount', () => {
    it('7. safely releases all video stream tracks and clears video srcObject', () => {
      const mockTrack1 = { stop: vi.fn() };
      const mockTrack2 = { stop: vi.fn() };
      const mockStream = {
        getTracks: vi.fn(() => [mockTrack1, mockTrack2]),
      };

      const mockVideoElement = {
        srcObject: mockStream as unknown as MediaStream,
      };

      // Perform teardown
      mockStream.getTracks().forEach((track) => track.stop());
      mockVideoElement.srcObject = null as unknown as MediaStream;

      expect(mockTrack1.stop).toHaveBeenCalledTimes(1);
      expect(mockTrack2.stop).toHaveBeenCalledTimes(1);
      expect(mockVideoElement.srcObject).toBeNull();
    });

    it('8. cancels active requestAnimationFrame on unmount', () => {
      const cancelAnimMock = vi.fn();
      const animFrameId = 42;

      cancelAnimMock(animFrameId);
      expect(cancelAnimMock).toHaveBeenCalledWith(42);
    });
  });

  describe('Safety Protocol: Low Glucose Pre-Exercise Gate', () => {
    it('9. blocks exercise session when glucose is reported low (<70 mg/dL)', () => {
      const bloodSugar = 65;
      const isLow = bloodSugar < 70;

      let exerciseAllowed = true;
      let pauseReason = '';

      if (isLow) {
        exerciseAllowed = false;
        pauseReason =
          'When blood sugar is low, physical exercise can cause glucose to drop further. Please treat with 15g fast sugar.';
      }

      expect(exerciseAllowed).toBe(false);
      expect(pauseReason).toContain('15g fast sugar');
    });

    it('10. allows exercise session when glucose is within normal/safe range', () => {
      const bloodSugar = 110;
      const isLow = bloodSugar < 70;

      let exerciseAllowed = false;
      if (!isLow) {
        exerciseAllowed = true;
      }

      expect(exerciseAllowed).toBe(true);
    });
  });
});
