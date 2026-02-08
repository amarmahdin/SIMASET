import axios from 'axios'
import { apiUrl } from '../utils/apiBase.js'

export const loginAPI = async (email, password) => {
  const response = await axios.post(apiUrl('/login'), { email, password }, { withCredentials: true })
  return response.data
}

export const logoutAPI = async () => {
  const response = await axios.delete(apiUrl('/logout'), { withCredentials: true })
  return response.data
}

export const meAPI = async () => {
  // Use validateStatus to prevent axios from throwing on 401
  // This prevents the error from appearing in browser console as a failed request
  // 401 is expected when checking auth status (user not logged in)
  const response = await axios.get(apiUrl('/me'), { 
    withCredentials: true,
    validateStatus: (status) => {
      // Don't throw error for 401 (unauthorized) - this is expected behavior
      // Only throw for server errors (500+)
      return status < 500
    }
  })
  
  // If 401, return null or throw a controlled error that won't log to console
  if (response.status === 401) {
    // Create error without triggering console error
    const error = new Error('Not authenticated')
    error.response = response
    error.status = 401
    throw error
  }
  
  return response.data
}
