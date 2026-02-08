import React, { useState } from 'react'
import Navbar from '../components/Navbar'
import Sidebar from '../components/Sidebar'

const Layout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const openSidebar = () => {
    console.log('Opening sidebar')
    setSidebarOpen(true)
  }

  const closeSidebar = () => {
    console.log('Closing sidebar')
    setSidebarOpen(false)
  }

  return (
    <div className="min-h-screen flex">
      {/* Mobile sidebar overlay */}
      <div
        className={`fixed inset-0 z-40 bg-transparent lg:hidden transition-opacity duration-300 ${
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={closeSidebar}
      />

      {/* Sidebar */}
      <div className={`
        fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 ease-in-out
        lg:translate-x-0 lg:static lg:inset-0
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        lg:transform-none
      `}>
        <Sidebar onClose={closeSidebar} />
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        <Navbar onMenuClick={openSidebar} />
        <main className="flex-1 bg-[#eff4f9] p-2 sm:p-4 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  )
}

export default Layout
