// ProfileQRCode.js
import React, { useState, useEffect } from 'react';
import axios from 'axios';

const ProfileQRCode = ({ darkMode, userData }) => {
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchQRCode = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('authToken');
      const response = await axios.get(
        `http://localhost:8080/api/users/${userData.userId}/qr-code`,
        {
          responseType: 'blob',
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );
      
      const blob = new Blob([response.data], { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      setQrCodeUrl(url);
    } catch (error) {
      console.error('Error fetching QR code:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userData.userId) {
      fetchQRCode();
    }
  }, [userData.userId]);

  return (
    <div style={{
      padding: '20px',
      backgroundColor: darkMode ? '#1e1e1e' : 'white',
      borderRadius: '8px',
      textAlign: 'center'
    }}>
      <h3 style={{ color: darkMode ? '#ffffff' : '#000000', marginBottom: '15px' }}>
        Your QR Code
      </h3>
      <p style={{ color: darkMode ? '#b0b0b0' : '#7f8c8d', marginBottom: '20px' }}>
        User ID: <strong>{userData.userId}</strong>
      </p>
      
      {loading ? (
        <div>Loading QR code...</div>
      ) : qrCodeUrl ? (
        <div>
          <img 
            src={qrCodeUrl} 
            alt="User QR Code" 
            style={{ 
              width: '200px', 
              height: '200px', 
              border: '1px solid #ddd',
              marginBottom: '15px'
            }}
          />
          <div>
            <button 
              onClick={() => {
                const link = document.createElement('a');
                link.href = qrCodeUrl;
                link.download = `qr-code-${userData.userId}.png`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
              }}
              style={{
                backgroundColor: '#3498db',
                color: 'white',
                padding: '8px 16px',
                borderRadius: '4px',
                border: 'none',
                cursor: 'pointer',
                marginRight: '10px'
              }}
            >
              Download QR Code
            </button>
            <button 
              onClick={fetchQRCode}
              style={{
                backgroundColor: '#95a5a6',
                color: 'white',
                padding: '8px 16px',
                borderRadius: '4px',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              Refresh
            </button>
          </div>
        </div>
      ) : (
        <div>No QR code available</div>
      )}
    </div>
  );
};

export default ProfileQRCode;