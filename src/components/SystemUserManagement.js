import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Sidebar from './Sidebar';

const SystemUserManagement = ({ 
  userType, 
  onSignOut, 
  userData, 
  sidebarVisible, 
  setSidebarVisible,
  darkMode
}) => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [processing, setProcessing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewType, setViewType] = useState('all'); // 'all', 'admins', 'system_owners', 'users'
  const [currentOrganization, setCurrentOrganization] = useState(null);
  const [cascadeEnrollment, setCascadeEnrollment] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [hasOrganizer, setHasOrganizer] = useState(false);
  const [creatingOrganization, setCreatingOrganization] = useState(false);
  
  const navigate = useNavigate();

  useEffect(() => {
    console.log('SystemUserManagement mounted - userType:', userType, 'userData:', userData);
    
    const fetchData = async () => {
      try {
        setLoading(true);
        setError(null);
        const token = localStorage.getItem('authToken');
        
        if (!token) {
          throw new Error('No authentication token found');
        }

        // Check user permissions before making requests
        if (userData.accountType === 'SYSTEM_OWNER') {
          // Fetch current organization for system owner FIRST
          let currentOrgId = null;
          try {
            const orgResponse = await axios.get(`http://localhost:8080/api/organizers/by-user/${userData.id}`, {
              headers: { Authorization: `Bearer ${token}` }
            });
            currentOrgId = orgResponse.data.id;
            setCurrentOrganization(currentOrgId);
            setHasOrganizer(true);
          } catch (orgError) {
            // Handle case where system owner doesn't have an organizer
            console.warn('System owner does not have an organizer profile');
            setCurrentOrganization(null);
            setHasOrganizer(false);
          }
          
          // Fetch all users (system owner has access to all)
          let response;
          try {
            response = await axios.get('http://localhost:8080/api/users/system/all', {
              headers: { Authorization: `Bearer ${token}` },
              timeout: 10000
            });
          } catch (systemError) {
            // Fallback to regular users endpoint if system endpoint fails
            console.warn('System endpoint failed, falling back to regular users endpoint');
            response = await axios.get('http://localhost:8080/api/users', {
              headers: { Authorization: `Bearer ${token}` },
              timeout: 10000
            });
          }
          
          // Transform users data with enrollment status - use currentOrgId instead of currentOrganization
          const transformedUsers = response.data.map(user => ({
            id: user.id,
            userId: user.userId,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            accountType: user.accountType,
            ministry: user.ministry,
            apostolate: user.apostolate,
            isDeactivated: user.isDeactivated,
            enrolledOrganizations: user.enrolledOrganizations || [],
            isEnrolledInCurrentOrg: user.enrolledOrganizations?.some(org => org.id === currentOrgId) || false,
            createdAt: user.createdAt
          }));

          setUsers(transformedUsers);
          
        } else if (userData.accountType === 'ADMIN') {
          // Fetch current organization for admin FIRST
          let currentOrgId = null;
          try {
            const orgResponse = await axios.get(`http://localhost:8080/api/organizers/by-user/${userData.id}`, {
              headers: { Authorization: `Bearer ${token}` }
            });
            currentOrgId = orgResponse.data.id;
            setCurrentOrganization(currentOrgId);
            setHasOrganizer(true);
          } catch (orgError) {
            console.error('Admin does not have an organizer profile');
            setCurrentOrganization(null);
            setHasOrganizer(false);
          }
          
          // Fetch only non-admin users (admin access)
          const response = await axios.get('http://localhost:8080/api/users', {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 10000
          });
          
          // Transform users data with enrollment status - use currentOrgId instead of currentOrganization
          const transformedUsers = response.data.map(user => ({
            id: user.id,
            userId: user.userId,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            accountType: user.accountType,
            ministry: user.ministry,
            apostolate: user.apostolate,
            isDeactivated: user.isDeactivated,
            enrolledOrganizations: user.enrolledOrganizations || [],
            isEnrolledInCurrentOrg: user.enrolledOrganizations?.some(org => org.id === currentOrgId) || false,
            createdAt: user.createdAt
          }));

          setUsers(transformedUsers);
        } else {
          // Regular users shouldn't access this page
          setError('Access denied. You do not have permission to view this page.');
          navigate('/dashboard');
        }
        
      } catch (err) {
        let errorMsg = 'Failed to fetch data';
        
        if (err.code === 'ECONNABORTED') {
          errorMsg = 'Request timed out. Please check if the server is running.';
        } else if (err.response) {
          if (err.response.status === 403) {
            errorMsg = 'Access denied. You do not have permission to view this resource.';
          } else if (err.response.status === 404) {
            errorMsg = 'Resource not found. The requested organizer profile does not exist.';
            setCurrentOrganization(null);
            setHasOrganizer(false);
          } else {
            errorMsg = err.response.data?.message || 
                      `Server error: ${err.response.status}`;
          }
        } else if (err.request) {
          errorMsg = 'No response from server. Please check if the backend is running.';
        } else if (err.message) {
          errorMsg = err.message;
        }

        setError(errorMsg);
        
        if (err.response?.status === 401) {
          onSignOut();
          navigate('/');
        }
      } finally {
        setLoading(false);
      }
    };

    if (userData?.id && userData?.accountType) {
      fetchData();
    } else {
      setLoading(false);
      setError('User data not available');
    }
  }, [userData?.id, userData?.accountType, onSignOut, navigate, userType]);

  const handleManualRefresh = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const token = localStorage.getItem('authToken');
      
      // Check user permissions before making requests
      if (userData.accountType === 'SYSTEM_OWNER') {
        // Get current organization ID first
        let currentOrgId = currentOrganization;
        if (!currentOrgId) {
          try {
            const orgResponse = await axios.get(`http://localhost:8080/api/organizers/by-user/${userData.id}`, {
              headers: { Authorization: `Bearer ${token}` }
            });
            currentOrgId = orgResponse.data.id;
            setCurrentOrganization(currentOrgId);
            setHasOrganizer(true);
          } catch (orgError) {
            console.warn('No organizer profile found');
            setHasOrganizer(false);
          }
        }
        
        // Fetch all users (system owner has access to all)
        let response;
        try {
          response = await axios.get('http://localhost:8080/api/users/system/all', {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 10000
          });
        } catch (systemError) {
          // Fallback to regular users endpoint if system endpoint fails
          response = await axios.get('http://localhost:8080/api/users', {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 10000
          });
        }

        // Transform users data with enrollment status
        const transformedUsers = response.data.map(user => ({
          id: user.id,
          userId: user.userId,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          accountType: user.accountType,
          ministry: user.ministry,
          apostolate: user.apostolate,
          isDeactivated: user.isDeactivated,
          enrolledOrganizations: user.enrolledOrganizations || [],
          isEnrolledInCurrentOrg: user.enrolledOrganizations?.some(org => org.id === currentOrgId) || false,
          createdAt: user.createdAt
        }));

        setUsers(transformedUsers);
        
      } else if (userData.accountType === 'ADMIN') {
        // Get current organization ID first
        let currentOrgId = currentOrganization;
        if (!currentOrgId) {
          try {
            const orgResponse = await axios.get(`http://localhost:8080/api/organizers/by-user/${userData.id}`, {
              headers: { Authorization: `Bearer ${token}` }
            });
            currentOrgId = orgResponse.data.id;
            setCurrentOrganization(currentOrgId);
            setHasOrganizer(true);
          } catch (orgError) {
            console.warn('No organizer profile found');
            setHasOrganizer(false);
          }
        }

        // Fetch only non-admin users (admin access)
        const response = await axios.get('http://localhost:8080/api/users', {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 10000
        });

        // Transform users data with enrollment status
        const transformedUsers = response.data.map(user => ({
          id: user.id,
          userId: user.userId,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          accountType: user.accountType,
          ministry: user.ministry,
          apostolate: user.apostolate,
          isDeactivated: user.isDeactivated,
          enrolledOrganizations: user.enrolledOrganizations || [],
          isEnrolledInCurrentOrg: user.enrolledOrganizations?.some(org => org.id === currentOrgId) || false,
          createdAt: user.createdAt
        }));

        setUsers(transformedUsers);
      }
      
      setSuccessMessage('Data refreshed successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      let errorMsg = 'Failed to refresh data';
      
      if (err.code === 'ECONNABORTED') {
        errorMsg = 'Request timed out. Please check if the server is running.';
      } else if (err.response) {
        if (err.response.status === 403) {
          errorMsg = 'Access denied. You do not have permission to refresh this data.';
        } else if (err.response.status === 404) {
          errorMsg = 'Resource not found.';
        } else {
          errorMsg = err.response.data?.message || 
                    `Server error: ${err.response.status}`;
        }
      } else if (err.request) {
        errorMsg = 'No response from server. Please check if the backend is running.';
      } else if (err.message) {
        errorMsg = err.message;
      }

      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleEnrollUser = async (userId, cascade = false) => {
    try {
      setProcessing(true);
      const token = localStorage.getItem('authToken');
      
      if (!currentOrganization) {
        throw new Error('No organization found for enrollment');
      }

      // Find the user object to check account type
      const userToEnroll = users.find(user => user.id === userId);
      
      const endpoint = cascade && userToEnroll?.accountType === 'ADMIN' 
        ? `http://localhost:8080/api/users/${userId}/enroll-with-users`
        : `http://localhost:8080/api/users/${userId}/enroll`;

      await axios.post(
        endpoint,
        { organizationId: currentOrganization },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      );

      // Update UI optimistically
      setUsers(prevUsers => 
        prevUsers.map(user => 
          user.id === userId 
            ? { 
                ...user, 
                enrolledOrganizations: [
                  ...(user.enrolledOrganizations || []),
                  { id: currentOrganization }
                ],
                isEnrolledInCurrentOrg: true
              }
            : user
        )
      );
      
      setSuccessMessage(cascade 
        ? 'Admin and associated users enrolled successfully!' 
        : 'User enrolled successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
      
      // Reset cascade checkbox
      setCascadeEnrollment(false);
      setSelectedUserId(null);
      
    } catch (err) {
      console.error('Enrollment error:', err.response?.data);
      let errorMsg = 'Failed to enroll user. Please try again.';
      
      if (err.response?.status === 403) {
        errorMsg = 'Access denied. You do not have permission to enroll users.';
      } else if (err.response?.status === 404) {
        errorMsg = 'Organization or user not found.';
      } else if (err.response?.data?.message) {
        errorMsg = err.response.data.message;
      }
      
      setError(errorMsg);
    } finally {
      setProcessing(false);
    }
  };

  const handleUnenrollUser = async (userId) => {
    try {
      setProcessing(true);
      const token = localStorage.getItem('authToken');

      if (!currentOrganization) {
        throw new Error('No organization found for unenrollment');
      }

      await axios.post(
        `http://localhost:8080/api/users/${userId}/unenroll`,
        { organizationId: currentOrganization },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      // Update UI optimistically
      setUsers(prevUsers => 
        prevUsers.map(user => 
          user.id === userId 
            ? { 
                ...user, 
                enrolledOrganizations: user.enrolledOrganizations?.filter(org => org.id !== currentOrganization) || [],
                isEnrolledInCurrentOrg: false
              }
            : user
        )
      );
      
      setSuccessMessage('User unenrolled successfully!');
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      console.error('Unenrollment error:', err.response?.data);
      let errorMsg = 'Failed to unenroll user';
      
      if (err.response?.status === 403) {
        errorMsg = 'Access denied. You do not have permission to unenroll users.';
      } else if (err.response?.status === 404) {
        errorMsg = 'Organization or user not found.';
      } else if (err.response?.data?.message) {
        errorMsg = err.response.data.message;
      }
      
      setError(errorMsg);
    } finally {
      setProcessing(false);
    }
  };

  const handleCreateOrganization = async () => {
    try {
      setCreatingOrganization(true);
      const token = localStorage.getItem('authToken');
      
      const response = await axios.post(
        `http://localhost:8080/api/users/system-owner/${userData.id}/create-organization`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      );
      
      setSuccessMessage('Organization created successfully!');
      setHasOrganizer(true);
      setCurrentOrganization(response.data.organization.id);
      
      // Refresh the page data
      handleManualRefresh();
      
    } catch (err) {
      console.error('Organization creation error:', err.response?.data);
      let errorMsg = 'Failed to create organization. Please try again.';
      
      if (err.response?.status === 403) {
        errorMsg = 'Access denied. You do not have permission to create organizations.';
      } else if (err.response?.status === 409) {
        errorMsg = 'Organization already exists for this system owner.';
      } else if (err.response?.data?.message) {
        errorMsg = err.response.data.message;
      }
      
      setError(errorMsg);
    } finally {
      setCreatingOrganization(false);
    }
  };

  const handleCascadeCheckboxChange = (userId, checked) => {
    setCascadeEnrollment(checked);
    setSelectedUserId(userId);
  };

  const clearSearch = () => {
    setSearchTerm('');
  };

  // Filter users based on view type
  const filteredUsersByType = useMemo(() => {
    switch (viewType) {
      case 'admins':
        return users.filter(user => user.accountType === 'ADMIN');
      case 'system_owners':
        return users.filter(user => user.accountType === 'SYSTEM_OWNER');
      case 'users':
        return users.filter(user => user.accountType === 'USER');
      default:
        return users;
    }
  }, [users, viewType]);

  // Search functionality
  const filteredUsers = useMemo(() => {
    if (!searchTerm.trim()) {
      return filteredUsersByType;
    }

    const searchLower = searchTerm.toLowerCase();
    return filteredUsersByType.filter(user => {
      const fullName = `${user.firstName} ${user.lastName}`.toLowerCase();
      const email = user.email.toLowerCase();
      return fullName.includes(searchLower) || email.includes(searchLower);
    });
  }, [filteredUsersByType, searchTerm]);

  const handleSignOut = () => {
    onSignOut();
    navigate('/');
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch (error) {
      return 'Invalid date';
    }
  };

  const styles = {
    container: {
      display: 'flex',
      minHeight: '100vh',
      backgroundColor: darkMode ? '#121212' : '#f8f9fa',
      position: 'relative',
      color: darkMode ? '#ffffff' : '#000000',
    },
    loadingContainer: {
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      height: '100vh',
      fontSize: '1.5rem',
      color: darkMode ? '#ffffff' : '#000000',
      flexDirection: 'column',
      gap: '1rem',
    },
    mainContent: {
      flex: 1,
      padding: '2rem',
      minHeight: 'calc(100vh - 60px)',
      display: 'flex',
      flexDirection: 'column',
      marginLeft: sidebarVisible ? '250px' : '0'
    },
    header: {
      textAlign: 'center',
      marginBottom: '2rem',
      padding: '0 1rem',
    },
    title: {
      fontSize: '2.5rem',
      color: darkMode ? '#ffffff' : '#2c3e50',
      marginBottom: '0.5rem',
    },
    headerActions: {
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      gap: '1rem',
      marginTop: '1rem',
    },
    refreshButton: {
      backgroundColor: darkMode ? '#4CAF50' : '#28a745',
      color: 'white',
      border: 'none',
      padding: '0.5rem 1rem',
      borderRadius: '4px',
      cursor: 'pointer',
      fontSize: '0.9rem',
      opacity: loading ? 0.7 : 1,
      pointerEvents: loading ? 'none' : 'auto',
    },
    searchContainer: {
      marginBottom: '1rem',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '0.5rem',
    },
    searchBox: {
      padding: '0.75rem 1rem',
      fontSize: '1rem',
      border: darkMode ? '1px solid #444' : '1px solid #ddd',
      borderRadius: '8px',
      backgroundColor: darkMode ? '#2a2a2a' : '#ffffff',
      color: darkMode ? '#ffffff' : '#000000',
      width: '100%',
      maxWidth: '400px',
      outline: 'none',
      transition: 'border-color 0.3s ease',
    },
    searchBoxFocus: {
      borderColor: darkMode ? '#64b5f6' : '#3498db',
    },
    clearButton: {
      backgroundColor: darkMode ? '#666' : '#ccc',
      color: darkMode ? '#ffffff' : '#000000',
      border: 'none',
      padding: '0.75rem 1rem',
      borderRadius: '8px',
      cursor: 'pointer',
      fontSize: '0.9rem',
      minWidth: '60px',
    },
    searchStats: {
      textAlign: 'center',
      margin: '0.5rem 0',
      fontSize: '0.9rem',
      color: darkMode ? '#aaaaaa' : '#666666',
    },
    tableContainer: {
      overflowX: 'auto',
      marginTop: '1rem',
    },
    table: {
      width: '100%',
      borderCollapse: 'collapse',
      backgroundColor: darkMode ? '#1e1e1e' : 'white',
      boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
    },
    th: {
      backgroundColor: darkMode ? '#2a2a2a' : '#f8f9fa',
      padding: '1rem',
      textAlign: 'left',
      borderBottom: darkMode ? '1px solid #444' : '1px solid #ddd',
      fontWeight: '600',
      color: darkMode ? '#ffffff' : '#2c3e50',
    },
    td: {
      padding: '1rem',
      borderBottom: darkMode ? '1px solid #444' : '1px solid #ddd',
    },
    enrollButton: {
      backgroundColor: darkMode ? '#64b5f6' : '#3498db',
      color: 'white',
      border: 'none',
      padding: '0.5rem 1rem',
      borderRadius: '4px',
      cursor: 'pointer',
      marginRight: '0.5rem',
      opacity: processing ? 0.7 : 1,
      pointerEvents: processing ? 'none' : 'auto',
    },
    unenrollButton: {
      backgroundColor: darkMode ? '#e53935' : '#f44336',
      color: 'white',
      border: 'none',
      padding: '0.5rem 1rem',
      borderRadius: '4px',
      cursor: 'pointer',
      opacity: processing ? 0.7 : 1,
      pointerEvents: processing ? 'none' : 'auto',
    },
    successNotification: {
      position: 'fixed',
      top: '20px',
      right: '20px',
      zIndex: 9999,
      backgroundColor: darkMode ? '#2e7d32' : '#4CAF50',
      color: 'white',
      padding: '16px 24px',
      borderRadius: '8px',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
    },
    errorDisplay: {
      position: 'fixed',
      top: '20px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: 9999,
      width: '80%',
      maxWidth: '500px',
      backgroundColor: darkMode ? '#3a1c1c' : '#fdecea',
      color: '#d32f2f',
      padding: '16px',
      borderRadius: '8px',
      display: 'flex',
      alignItems: 'center',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
    },
    errorCloseButton: {
      marginLeft: 'auto',
      background: 'none',
      border: 'none',
      color: '#d32f2f',
      fontSize: '1.2rem',
      cursor: 'pointer',
      padding: '0 5px',
    },
    statusBadge: {
      display: 'inline-block',
      padding: '0.25rem 0.5rem',
      borderRadius: '12px',
      fontSize: '0.8rem',
      fontWeight: '600',
    },
    enrolledBadge: {
      backgroundColor: darkMode ? '#2e7d32' : '#4CAF50',
      color: 'white',
    },
    notEnrolledBadge: {
      backgroundColor: darkMode ? '#FF9800' : '#FFC107',
      color: darkMode ? '#ffffff' : '#000000',
    },
    sameOrgBadge: {
      backgroundColor: darkMode ? '#1976D2' : '#2196F3',
      color: 'white',
    },
    tabContainer: {
      display: 'flex',
      marginBottom: '1rem',
      borderBottom: darkMode ? '1px solid #444' : '1px solid #ddd',
      justifyContent: 'center',
      flexWrap: 'wrap',
    },
    tabButton: {
      padding: '0.5rem 1rem',
      border: 'none',
      backgroundColor: 'transparent',
      color: darkMode ? '#ffffff' : '#000000',
      cursor: 'pointer',
      marginRight: '0.5rem',
      marginBottom: '0.5rem',
    },
    activeTab: {
      borderBottom: `2px solid ${darkMode ? '#64b5f6' : '#3498db'}`,
      fontWeight: 'bold',
    },
    loadingRow: {
      textAlign: 'center',
      padding: '2rem',
      color: darkMode ? '#aaaaaa' : '#666666',
    },
    emptyState: {
      textAlign: 'center',
      padding: '3rem',
      color: darkMode ? '#aaaaaa' : '#666666',
      fontSize: '1.1rem',
    },
    cascadeOption: {
      marginTop: '0.5rem',
      display: 'flex',
      alignItems: 'center',
      fontSize: '0.8rem',
    },
    cascadeCheckbox: {
      marginRight: '0.5rem',
    },
    cascadeLabel: {
      color: darkMode ? '#b0b0b0' : '#666',
      cursor: 'pointer',
    },
    adminBadge: {
      backgroundColor: darkMode ? '#9b59b6' : '#8e44ad',
      color: 'white',
      padding: '0.2rem 0.5rem',
      borderRadius: '4px',
      fontSize: '0.7rem',
      marginLeft: '0.5rem',
    },
    systemOwnerBadge: {
      backgroundColor: darkMode ? '#e74c3c' : '#c0392b',
      color: 'white',
      padding: '0.2rem 0.5rem',
      borderRadius: '4px',
      fontSize: '0.7rem',
      marginLeft: '0.5rem',
    },
    noOrgWarning: {
      backgroundColor: darkMode ? '#333' : '#f8f9fa',
      color: darkMode ? '#ffffff' : '#000000',
      padding: '1rem',
      borderRadius: '8px',
      marginBottom: '1rem',
      textAlign: 'center',
      border: darkMode ? '1px solid #444' : '1px solid ',
    },
    createOrgButton: {
      backgroundColor: darkMode ? '#4CAF50' : '#28a745',
      color: 'white',
      border: 'none',
      padding: '0.5rem 1rem',
      borderRadius: '4px',
      cursor: 'pointer',
      marginLeft: '1rem',
      fontSize: '0.9rem',
      opacity: creatingOrganization ? 0.7 : 1,
    },
    noAccessMessage: {
      textAlign: 'center',
      padding: '3rem',
      fontSize: '1.2rem',
      color: darkMode ? '#ffffff' : '#000000',
    }
  };

  if (loading) {
    return (
      <div style={styles.container}>
        <Sidebar 
          userType={userType}
          onSignOut={handleSignOut}
          sidebarVisible={sidebarVisible}
          setSidebarVisible={setSidebarVisible}
          darkMode={darkMode}
          userData={userData}
        />
        <div style={styles.loadingContainer}>
          <div>Loading system users...</div>
        </div>
      </div>
    );
  }

  // Check if user has access to this page
  if (userData.accountType !== 'SYSTEM_OWNER' && userData.accountType !== 'ADMIN') {
    return (
      <div style={styles.container}>
        <Sidebar 
          userType={userType}
          onSignOut={handleSignOut}
          sidebarVisible={sidebarVisible}
          setSidebarVisible={setSidebarVisible}
          darkMode={darkMode}
          userData={userData}
        />
        <div style={styles.mainContent}>
          <div style={styles.noAccessMessage}>
            <h2>Access Denied</h2>
            <p>You do not have permission to view this page.</p>
            <button 
              style={styles.refreshButton}
              onClick={() => navigate('/dashboard')}
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      {successMessage && (
        <div style={styles.successNotification}>
          <div>✓</div>
          <div>{successMessage}</div>
        </div>
      )}

      {error && (
        <div style={styles.errorDisplay}>
          <div>⚠️</div>
          <div>{error}</div>
          <button onClick={() => setError(null)} style={styles.errorCloseButton}>×</button>
        </div>
      )}

      <Sidebar 
        userType={userType}
        onSignOut={handleSignOut}
        sidebarVisible={sidebarVisible}
        setSidebarVisible={setSidebarVisible}
        darkMode={darkMode}
        userData={userData}
      />

      <div style={styles.mainContent}>
        <div style={styles.header}>
          <h1 style={styles.title}>System User Management</h1>
          <p>Manage all users across the entire system</p>
          
          <div style={styles.headerActions}>
            <button 
              style={styles.refreshButton}
              onClick={handleManualRefresh}
              disabled={loading}
            >
              {loading ? 'Refreshing...' : '🔄 Refresh Data'}
            </button>
          </div>
        </div>

        {!hasOrganizer && userData.accountType === 'SYSTEM_OWNER' && (
          <div style={styles.noOrgWarning}>
            <strong>Warning:</strong> You don't have an organizer profile. 
            You won't be able to enroll users until you create an organizer profile.
            <button 
              style={styles.createOrgButton}
              onClick={handleCreateOrganization}
              disabled={creatingOrganization}
            >
              {creatingOrganization ? 'Creating...' : 'Create Organization'}
            </button>
          </div>
        )}

        {!hasOrganizer && userData.accountType === 'ADMIN' && (
          <div style={styles.noOrgWarning}>
            <strong>Warning:</strong> You don't have an organizer profile. 
            Please contact a system administrator to create an organizer profile for you.
          </div>
        )}

        <div style={styles.tabContainer}>
          <button 
            style={{...styles.tabButton, ...(viewType === 'all' && styles.activeTab)}}
            onClick={() => setViewType('all')}
          >
            All Users ({users.length})
          </button>
          <button 
            style={{...styles.tabButton, ...(viewType === 'admins' && styles.activeTab)}}
            onClick={() => setViewType('admins')}
          >
            Admins ({users.filter(u => u.accountType === 'ADMIN').length})
          </button>
          {userData.accountType === 'SYSTEM_OWNER' && (
            <button 
              style={{...styles.tabButton, ...(viewType === 'system_owners' && styles.activeTab)}}
              onClick={() => setViewType('system_owners')}
            >
              System Owners ({users.filter(u => u.accountType === 'SYSTEM_OWNER').length})
            </button>
          )}
          <button 
            style={{...styles.tabButton, ...(viewType === 'users' && styles.activeTab)}}
            onClick={() => setViewType('users')}
          >
            Regular Users ({users.filter(u => u.accountType === 'USER').length})
          </button>
        </div>

        <div style={styles.searchContainer}>
          <input
            type="text"
            placeholder="Search by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              ...styles.searchBox,
              ...(searchTerm && styles.searchBoxFocus)
            }}
          />
          {searchTerm && (
            <button
              onClick={clearSearch}
              style={styles.clearButton}
              title="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        {searchTerm && (
          <div style={styles.searchStats}>
            Showing {filteredUsers.length} of {filteredUsersByType.length} users matching "{searchTerm}"
          </div>
        )}

        <div style={styles.tableContainer}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>User ID</th>
                <th style={styles.th}>Name</th>
                <th style={styles.th}>Email</th>
                <th style={styles.th}>Role</th>
                <th style={styles.th}>Status</th>
                <th style={styles.th}>Created</th>
                <th style={styles.th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {processing && (
                <tr>
                  <td colSpan="7" style={styles.loadingRow}>
                    Processing...
                  </td>
                </tr>
              )}
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan="7" style={styles.emptyState}>
                    {searchTerm ? 
                      `No users found matching "${searchTerm}"` : 
                      'No users found'
                    }
                  </td>
                </tr>
              ) : (
                filteredUsers.map(user => (
                  <tr key={user.id}>
                    <td style={styles.td}>#{user.userId}</td>
                    <td style={styles.td}>
                      {user.firstName} {user.lastName}
                      {user.accountType === 'ADMIN' && (
                        <span style={styles.adminBadge}>Admin</span>
                      )}
                      {user.accountType === 'SYSTEM_OWNER' && (
                        <span style={styles.systemOwnerBadge}>System Owner</span>
                      )}
                    </td>
                    <td style={styles.td}>{user.email}</td>
                    <td style={styles.td}>
                      {user.accountType === 'SYSTEM_OWNER' ? 'System Owner' :
                       user.accountType === 'ADMIN' ? 'Admin' : 'User'}
                    </td>
                    <td style={styles.td}>
                      {user.isEnrolledInCurrentOrg ? (
                        <span style={{...styles.statusBadge, ...styles.sameOrgBadge}}>Enrolled</span>
                      ) : user.enrolledOrganizations?.length > 0 ? (
                        <span style={{...styles.statusBadge, ...styles.enrolledBadge}}>
                          Enrolled in {user.enrolledOrganizations.length} org(s)
                        </span>
                      ) : (
                        <span style={{...styles.statusBadge, ...styles.notEnrolledBadge}}>Not Enrolled</span>
                      )}
                    </td>
                    <td style={styles.td}>
                      {formatDate(user.createdAt)}
                    </td>
                    <td style={styles.td}>
                      {hasOrganizer && currentOrganization ? (
                        !user.isEnrolledInCurrentOrg ? (
                          <div>
                            <button
                              style={styles.enrollButton}
                              onClick={() => handleEnrollUser(user.id, false)}
                              disabled={processing}
                            >
                              {processing ? 'Processing...' : 'Enroll'}
                            </button>
                            {user.accountType === 'ADMIN' && (
                              <div style={styles.cascadeOption}>
                                <input
                                  type="checkbox"
                                  id={`cascade-${user.id}`}
                                  checked={cascadeEnrollment && selectedUserId === user.id}
                                  onChange={(e) => handleCascadeCheckboxChange(user.id, e.target.checked)}
                                  style={styles.cascadeCheckbox}
                                  disabled={processing}
                                />
                                <label htmlFor={`cascade-${user.id}`} style={styles.cascadeLabel}>
                                  Enroll with users
                                </label>
                              </div>
                            )}
                          </div>
                        ) : (
                          <button
                            style={styles.unenrollButton}
                            onClick={() => handleUnenrollUser(user.id)}
                            disabled={processing}
                          >
                            {processing ? 'Processing...' : 'Unenroll'}
                          </button>
                        )
                      ) : (
                        <span style={{color: darkMode ? '#aaa' : '#666', fontSize: '0.9rem'}}>
                          No organizer
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SystemUserManagement;