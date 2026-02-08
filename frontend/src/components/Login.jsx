import { useState, useEffect } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { login, checkAuth } from '../features/authSlice'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { FaCheckCircle } from 'react-icons/fa'

function Login() {
  const { isAuthenticated, loading, error } = useSelector((state) => state.auth)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showSuccess, setShowSuccess] = useState(false)

  // Don't check auth on login page - user is clearly not authenticated
  // This prevents unnecessary 401 errors in console
  // useEffect(() => {
  //   dispatch(checkAuth())
  // }, [dispatch])

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard')
    }
  }, [isAuthenticated, navigate])

  // Check if email verification was successful
  useEffect(() => {
    const verified = searchParams.get('verified')
    if (verified === 'true') {
      setShowSuccess(true)
      // Remove query parameter from URL
      setSearchParams({})
      // Hide success message after 5 seconds
      const timer = setTimeout(() => {
        setShowSuccess(false)
      }, 5000)
      return () => clearTimeout(timer)
    }
  }, [searchParams, setSearchParams])

  const handleLogin = async (e) => {
    e.preventDefault()
    dispatch(login({ email, password }))
  }

  return (
    <div className="min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 bg-white">
      <div className='flex flex-col lg:flex-row w-full max-w-4xl shadow-2xl rounded-2xl overflow-hidden'>
        <div className="hidden lg:block lg:w-1/2">
          <img src="/assets/login.jpg" alt="Login Background" className="h-full w-full object-cover" />
        </div>
        <div className="w-full lg:w-1/2 flex items-center justify-center p-8 sm:p-12 bg-white">
          <div className="max-w-md w-full space-y-6">
            <div>
              <h2 className="text-center text-3xl font-extrabold text-gray-900">LOGIN</h2>
              <p className="mt-2 text-center text-sm text-gray-600">
                Welcome to SIMASET - Sistem Manajemen Aset
              </p>
            </div>
            <form className="space-y-6" onSubmit={handleLogin}>
              {showSuccess && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                  <div className="flex items-center justify-center">
                    <FaCheckCircle className="text-green-600 text-xl mr-2" />
                    <p className="text-green-800 font-medium text-sm">
                      Email berhasil diverifikasi! Silakan login dengan akun Anda.
                    </p>
                  </div>
                </div>
              )}
              {error && (
                <div className="text-center text-red-600">
                  {error}
                </div>
              )}
              <div>
                <label htmlFor="email" className='text-base font-bold text-[#4D5E80]'>
                  <div className='flex'>Username <p className='text-red-600 ml-1'>*</p></div>
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-lg mt-2 mb-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                  placeholder="Masukan Email"
                />
                <label htmlFor="password" className='text-base font-bold text-[#4D5E80]'>
                  <div className='flex'>Password <p className='text-red-600 ml-1'>*</p></div>
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-lg mt-2 focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                  placeholder="Masukan Password"
                />
              </div>
              <div>
                <button
                  type="submit"
                  disabled={loading}
                  className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                >
                  {loading ? 'Logging in...' : 'Login'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
