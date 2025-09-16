import React, { useRef, useEffect, useState } from 'react';
import jsQR from 'jsqr';

const QRScanner = ({ onScan, onClose, darkMode }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const animationFrameRef = useRef(null);
  
  const [error, setError] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [hasPermission, setHasPermission] = useState(null); // null = not determined yet
  const [isScanningActive, setIsScanningActive] = useState(true);

  useEffect(() => {
    startCamera();
    
    return () => {
      cleanup();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cleanup = () => {
    setIsScanningActive(false);
    setScanning(false);
    
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
      });
      streamRef.current = null;
    }
  };

  const startCamera = async () => {
    try {
      setError(null);
      
      // Check if browser supports getUserMedia
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError('Camera access is not supported in this browser');
        setHasPermission(false);
        return;
      }

      // Request camera permission with better constraints
      const constraints = {
        video: {
          facingMode: { ideal: 'environment' }, // Prefer back camera
          width: { ideal: 1280 },
          height: { ideal: 720 },
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setHasPermission(true);
        
        // Wait for video to be ready
        await new Promise((resolve) => {
          videoRef.current.onloadedmetadata = () => {
            resolve();
          };
        });
        
        await videoRef.current.play();
        setScanning(true);
        startQRScanning();
      }
      
    } catch (err) {
      console.error('Error accessing camera:', err);
      setHasPermission(false);
      
      if (err.name === 'NotAllowedError') {
        setError('Camera access denied. Please allow camera permissions in your browser settings.');
      } else if (err.name === 'NotFoundError') {
        setError('No camera found on this device.');
      } else if (err.name === 'NotReadableError') {
        setError('Camera is already in use by another application.');
      } else if (err.name === 'OverconstrainedError') {
        setError('Camera constraints could not be satisfied. Please try a different camera.');
      } else {
        setError('Cannot access camera: ' + err.message);
      }
    }
  };

  const startQRScanning = () => {
    if (!isScanningActive) return;
    
    const scanFrame = () => {
      if (!isScanningActive || !scanning || !videoRef.current || 
          videoRef.current.readyState !== videoRef.current.HAVE_ENOUGH_DATA) {
        if (isScanningActive) {
          animationFrameRef.current = requestAnimationFrame(scanFrame);
        }
        return;
      }
      
      try {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        
        if (!canvas || !video) {
          if (isScanningActive) {
            animationFrameRef.current = requestAnimationFrame(scanFrame);
          }
          return;
        }

        const context = canvas.getContext('2d');
        
        // Set canvas dimensions to match video
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        if (canvas.width === 0 || canvas.height === 0) {
          if (isScanningActive) {
            animationFrameRef.current = requestAnimationFrame(scanFrame);
          }
          return;
        }
        
        // Draw video frame to canvas
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        // Get image data for QR code detection
        const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
        
        // Use jsQR library to detect QR codes
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });
        
        if (code && code.data) {
          console.log('QR Code detected:', code.data);
          setIsScanningActive(false);
          
          // Process the QR code data
          processQRCode(code.data);
          return;
        }
      } catch (err) {
        console.error('QR detection error:', err);
      }
      
      if (isScanningActive) {
        animationFrameRef.current = requestAnimationFrame(scanFrame);
      }
    };
    
    animationFrameRef.current = requestAnimationFrame(scanFrame);
  };

  const processQRCode = (qrData) => {
    try {
      // Try to extract a 6-character code from various formats
      let extractedCode = null;
      
      // Case 1: Direct 6-character code
      if (/^[A-Z0-9]{6}$/i.test(qrData)) {
        extractedCode = qrData.toUpperCase();
      }
      // Case 2: URL with code parameter
      else if (qrData.includes('code=')) {
        try {
          const url = new URL(qrData);
          extractedCode = url.searchParams.get('code');
          if (extractedCode && extractedCode.length === 6) {
            extractedCode = extractedCode.toUpperCase();
          } else {
            extractedCode = null;
          }
        } catch (e) {
          console.error('Error parsing URL from QR code:', e);
        }
      }
      // Case 3: JSON format (if your app uses that)
      else if (qrData.startsWith('{') && qrData.endsWith('}')) {
        try {
          const data = JSON.parse(qrData);
          if (data.code && data.code.length === 6) {
            extractedCode = data.code.toUpperCase();
          }
        } catch (e) {
          console.error('Error parsing JSON from QR code:', e);
        }
      }
      
      if (extractedCode && extractedCode.length === 6) {
        onScan(extractedCode);
      } else {
        setError('Invalid QR code format. Expected a 6-character registration code.');
        setTimeout(() => {
          setError(null);
          setIsScanningActive(true);
          startQRScanning();
        }, 3000);
      }
    } catch (err) {
      console.error('Error processing QR code:', err);
      setError('Failed to process QR code: ' + err.message);
      setTimeout(() => {
        setError(null);
        setIsScanningActive(true);
        startQRScanning();
      }, 3000);
    }
  };

  const handleRetry = () => {
    setError(null);
    setHasPermission(null);
    setScanning(false);
    setIsScanningActive(true);
    cleanup();
    setTimeout(() => {
      startCamera();
    }, 100);
  };

  const handleClose = () => {
    cleanup();
    onClose();
  };

  const styles = {
    overlay: {
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.9)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 2000,
      padding: '20px',
    },
    scannerContainer: {
      width: '100%',
      maxWidth: '500px',
      position: 'relative',
      borderRadius: '12px',
      overflow: 'hidden',
      boxShadow: '0 0 30px rgba(255, 255, 255, 0.1)',
    },
    video: {
      width: '100%',
      height: 'auto',
      display: hasPermission && !error ? 'block' : 'none',
      objectFit: 'cover',
    },
    closeButton: {
      position: 'absolute',
      top: '15px',
      right: '15px',
      backgroundColor: '#e74c3c',
      color: 'white',
      border: 'none',
      borderRadius: '50%',
      width: '40px',
      height: '40px',
      fontSize: '20px',
      cursor: 'pointer',
      zIndex: 2001,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: '0 2px 10px rgba(0, 0, 0, 0.3)',
    },
    errorContainer: {
      backgroundColor: darkMode ? '#2c3e50' : '#ecf0f1',
      padding: '20px',
      borderRadius: '8px',
      textAlign: 'center',
      marginBottom: '20px',
      color: darkMode ? '#ecf0f1' : '#2c3e50',
      maxWidth: '400px',
    },
    errorText: {
      marginBottom: '15px',
      fontSize: '16px',
      lineHeight: '1.4',
    },
    retryButton: {
      padding: '10px 20px',
      backgroundColor: '#3498db',
      color: 'white',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      fontSize: '14px',
      marginRight: '10px',
    },
    manualInputButton: {
      padding: '10px 20px',
      backgroundColor: '#95a5a6',
      color: 'white',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      fontSize: '14px',
    },
    instructions: {
      color: 'white',
      textAlign: 'center',
      marginTop: '20px',
      fontSize: '16px',
      backgroundColor: 'rgba(0, 0, 0, 0.7)',
      padding: '15px',
      borderRadius: '6px',
      maxWidth: '400px',
    },
    scannerFrame: {
      position: 'absolute',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: '250px',
      height: '250px',
      border: '3px solid #3498db',
      borderRadius: '12px',
      boxShadow: '0 0 0 4000px rgba(0, 0, 0, 0.5)',
      zIndex: 10,
    },
    scannerCorners: {
      position: 'absolute',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: '250px',
      height: '250px',
      zIndex: 11,
    },
    corner: {
      position: 'absolute',
      width: '30px',
      height: '30px',
      border: '4px solid #3498db',
    },
    cornerTopLeft: {
      top: '0',
      left: '0',
      borderRight: 'none',
      borderBottom: 'none',
    },
    cornerTopRight: {
      top: '0',
      right: '0',
      borderLeft: 'none',
      borderBottom: 'none',
    },
    cornerBottomLeft: {
      bottom: '0',
      left: '0',
      borderRight: 'none',
      borderTop: 'none',
    },
    cornerBottomRight: {
      bottom: '0',
      right: '0',
      borderLeft: 'none',
      borderTop: 'none',
    },
    loadingText: {
      color: 'white',
      textAlign: 'center',
      fontSize: '18px',
      marginBottom: '20px',
    },
    permissionPrompt: {
      color: 'white',
      textAlign: 'center',
      fontSize: '18px',
      marginBottom: '20px',
    },
  };

  return (
    <div style={styles.overlay}>
      <button 
        style={styles.closeButton}
        onClick={handleClose}
        aria-label="Close scanner"
      >
        ×
      </button>
      
      {error ? (
        <div style={styles.errorContainer}>
          <div style={styles.errorText}>{error}</div>
          <div>
            <button 
              style={styles.retryButton}
              onClick={handleRetry}
            >
              Try Again
            </button>
            <button 
              style={styles.manualInputButton}
              onClick={handleClose}
            >
              Manual Input
            </button>
          </div>
        </div>
      ) : hasPermission === false ? (
        <div style={styles.errorContainer}>
          <div style={styles.errorText}>
            Camera access denied. Please check your browser permissions and refresh the page.
          </div>
          <button 
            style={styles.retryButton}
            onClick={handleRetry}
          >
            Retry
          </button>
        </div>
      ) : hasPermission === null ? (
        <div style={styles.loadingText}>
          Requesting camera access...
        </div>
      ) : (
        <>
          <div style={styles.scannerContainer}>
            <div style={styles.scannerFrame}></div>
            <div style={styles.scannerCorners}>
              <div style={{...styles.corner, ...styles.cornerTopLeft}}></div>
              <div style={{...styles.corner, ...styles.cornerTopRight}}></div>
              <div style={{...styles.corner, ...styles.cornerBottomLeft}}></div>
              <div style={{...styles.corner, ...styles.cornerBottomRight}}></div>
            </div>
            <video 
              ref={videoRef} 
              style={styles.video}
              playsInline
              muted
              autoPlay
            />
            <canvas 
              ref={canvasRef} 
              style={{ display: 'none' }} 
            />
          </div>
          
          <div style={styles.instructions}>
            <strong>Point your camera at a QR code</strong><br />
            The code should contain a 6-character registration code
          </div>
        </>
      )}
    </div>
  );
};

export default QRScanner;