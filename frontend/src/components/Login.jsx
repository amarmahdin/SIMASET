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
    <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4 sm:px-6 lg:px-8">
      <div className="relative w-full max-w-sm sm:max-w-md md:max-w-lg lg:max-w-xl">
        <img
          src="/assets/login.jpg"
          alt="Login Background"
          className="w-full h-auto rounded-2xl shadow-2xl object-cover"
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-[85%] max-w-xs sm:max-w-sm bg-white/95 backdrop-blur-sm rounded-xl shadow-xl p-5 sm:p-6">
            <div className="space-y-6">
              <div>
                <h2 className="text-center text-2xl sm:text-3xl font-extrabold text-gray-900">LOGIN</h2>
                <p className="mt-2 text-center text-xs sm:text-sm text-gray-600">
                  Welcome to SIMASET - Sistem Manajemen Aset
                </p>
              </div>
              <form className="space-y-4 sm:space-y-6" onSubmit={handleLogin}>
                {showSuccess && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3 sm:p-4 mb-2 sm:mb-4">
                    <div className="flex items-center justify-center">
                      <FaCheckCircle className="text-green-600 text-lg sm:text-xl mr-2" />
                      <p className="text-green-800 font-medium text-xs sm:text-sm">
                        Email berhasil diverifikasi! Silakan login dengan akun Anda.
                      </p>
                    </div>
                  </div>
                )}
                {error && (
                  <div className="text-center text-red-600 text-sm">
                    {error}
                  </div>
                )}
                <div>
                  <label htmlFor="email" className="text-sm sm:text-base font-bold text-[#4D5E80]">
                    <div className="flex">
                      Username <p className="text-red-600 ml-1">*</p>
                    </div>
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-lg mt-2 mb-2 focus:outline-none focus:ring-[#39AD1F] focus:border-[#39AD1F] focus:z-10 text-sm"
                    placeholder="Masukan Email"
                  />
                  <label htmlFor="password" className="text-sm sm:text-base font-bold text-[#4D5E80]">
                    <div className="flex">
                      Password <p className="text-red-600 ml-1">*</p>
                    </div>
                  </label>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-lg mt-2 focus:outline-none focus:ring-[#39AD1F] focus:border-[#39AD1F] focus:z-10 text-sm"
                    placeholder="Masukan Password"
                  />
                </div>
                <div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-[#39AD1F] hover:bg-[#2d8518] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#39AD1F] disabled:opacity-50"
                  >
                    {loading ? "Logging in..." : "Login"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
