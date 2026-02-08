import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useSelector, useDispatch } from 'react-redux'
import { useEffect } from 'react'
import { checkAuth } from './features/authSlice'
import Login from './components/Login'
import Dashboard from './pages/Dashboard'
import DashboardEmployee from './pages/DashboardEmployee'
import DashboardKordinator from './pages/DashboardKordinator'
import Users from './pages/Users'
import AddUser from './pages/AddUser'
import EditUser from './components/EditUser'
import DetailUser from './components/DetailUser'
import DetailMobil from './components/DetailMobil'
import EditMobil from './components/EditMobil'
import Mobils from './pages/Mobils'
import AddMobil from './pages/AddMobil'
import Jabatan from './pages/Jabatan'
import AddJabatan from './components/AddJabatan'
import EditJabatanPage from './components/EditJabatan'
import DetailJabatan from './components/DetailJabatan'
import ManageUserPermissions from './pages/ManageUserPermissions'
import Addpengajuan from './components/Addpengajuan'
import Editpengajuan from './components/Editpengajuan'
import Detailpengajuan from './components/Detailpengajuan'
import EditPermintaan from './components/EditPermintaan'
import DetailPermintaan from './components/DetailPermintaan'
import Pengajuan from './pages/Pengajuan'
import RiwayatPengajuan from './pages/RiwayatPengajuan'
import Permintaan from './pages/Permintaan'
import PendingPermintaan from './pages/PendingPermintaan'
import BorrowedPermintaan from './pages/BorrowedPermintaan'
import ReturnedPermintaan from './pages/ReturnedPermintaan'
import Pengemudi from './pages/Pengemudi'
import DataPengemudi from './pages/DataPengemudi'
import DetailPerjalanan from './pages/DetailPerjalanan'
import DetailPengemudi from './pages/DetailPengemudi'
import DashboardPengemudi from './pages/DashboardPengemudi'
import DashboardFinance from './pages/DashboardFinance'
import FinanceAdvance from './pages/FinanceAdvance'
import DetailReimburse from './components/DetailReimburse'
import DetailWalletTopup from './components/DetailWalletTopup'
import DetailAdvance from './components/DetailAdvance'
import ReimburseHistory from './pages/ReimburseHistory'
import WalletHistory from './pages/WalletHistory'
import WalletForm from './pages/WalletForm'
import DetailWalletPengeluaran from './pages/DetailWalletPengeluaran'
import RiwayatDriver from './pages/RiwayatDriver'
import DriverInspectionHistory from './pages/DriverInspectionHistory'
import DriverReturnCar from './pages/DriverReturnCar'
import DriverReturnHistory from './pages/DriverReturnHistory'
import DetailReturnPending from './components/DetailReturnPending'
import DetailInspection from './components/DetailInspection'
import RiwayatInspeksi from './pages/RiwayatInspeksi'
import RiwayatReturn from './pages/RiwayatReturn'
import RiwayatNotifikasi from './pages/RiwayatNotifikasi'
import RiwayatMessage from './pages/RiwayatMessage'
import VerifyPengajuan from './pages/VerifyPengajuan'
import SettingKopSurat from './pages/SettingKopSurat'
import './App.css'

function AppContent() {
  const { isAuthenticated } = useSelector((state) => state.auth)
  const dispatch = useDispatch()
  const location = useLocation()

  useEffect(() => {
    // Only check auth if not on login page
    // This prevents unnecessary 401 errors in console when user is on login page
    if (location.pathname !== '/login') {
      dispatch(checkAuth())
    }
  }, [dispatch, location.pathname])

  return (
    <Routes>
      {/* Public route - no auth required */}
      <Route path="/verify/pengajuan/:id" element={<VerifyPengajuan />} />
      <Route path="/login" element={!isAuthenticated ? <Login /> : <Navigate to="/dashboard" />} />
      <Route path="/dashboard" element={isAuthenticated ? <Dashboard /> : <Navigate to="/login" />} />
      <Route path="/dashboardemployee" element={isAuthenticated ? <DashboardEmployee /> : <Navigate to="/login" />} />
      <Route path="/dashboardkordinator" element={isAuthenticated ? <DashboardKordinator /> : <Navigate to="/login" />} />
      <Route path="/users" element={isAuthenticated ? <Users /> : <Navigate to="/login" />} />
      <Route path="/users/add" element={isAuthenticated ? <AddUser /> : <Navigate to="/login" />} />
      <Route path="/users/edit/:id" element={isAuthenticated ? <EditUser /> : <Navigate to="/login" />} />
      <Route path="/users/detail/:id" element={isAuthenticated ? <DetailUser /> : <Navigate to="/login" />} />
      <Route path="/pengemudi" element={isAuthenticated ? <Pengemudi /> : <Navigate to="/login" />} />
      <Route path="/pengemudi/data" element={isAuthenticated ? <DataPengemudi /> : <Navigate to="/login" />} />
      <Route path="/pengemudi/data/detail/:id" element={isAuthenticated ? <DetailPerjalanan /> : <Navigate to="/login" />} />
      <Route path="/pengemudi/detail/:id" element={isAuthenticated ? <DetailPengemudi /> : <Navigate to="/login" />} />
      <Route path="/dashboardpengemudi" element={isAuthenticated ? <DashboardPengemudi /> : <Navigate to="/login" />} />
      <Route path="/dashboardfinance" element={isAuthenticated ? <DashboardFinance /> : <Navigate to="/login" />} />
      <Route path="/driver/history" element={isAuthenticated ? <RiwayatDriver /> : <Navigate to="/login" />} />
      <Route path="/driver/inspection/history" element={isAuthenticated ? <DriverInspectionHistory /> : <Navigate to="/login" />} />
      <Route path="/driver/return/history" element={isAuthenticated ? <DriverReturnHistory /> : <Navigate to="/login" />} />
      <Route path="/driver/return-car" element={isAuthenticated ? <DriverReturnCar /> : <Navigate to="/login" />} />
      <Route path="/mobils" element={isAuthenticated ? <Mobils /> : <Navigate to="/login" />} />
      <Route path="/mobils/add" element={isAuthenticated ? <AddMobil /> : <Navigate to="/login" />} />
      <Route path="/mobils/edit/:id" element={isAuthenticated ? <EditMobil /> : <Navigate to="/login" />} />
      <Route path="/mobils/detail/:id" element={isAuthenticated ? <DetailMobil /> : <Navigate to="/login" />} />
      <Route path="/jabatan" element={isAuthenticated ? <Jabatan /> : <Navigate to="/login" />} />
      <Route path="/jabatan/add" element={isAuthenticated ? <AddJabatan /> : <Navigate to="/login" />} />
      <Route path="/jabatan/edit/:id" element={isAuthenticated ? <EditJabatanPage /> : <Navigate to="/login" />} />
      <Route path="/jabatan/detail/:id" element={isAuthenticated ? <DetailJabatan /> : <Navigate to="/login" />} />
      <Route path="/jabatan/user-permissions/:roleId/:userId?" element={isAuthenticated ? <ManageUserPermissions /> : <Navigate to="/login" />} />
      <Route path="/pengajuan" element={isAuthenticated ? <Pengajuan /> : <Navigate to="/login" />} />
      <Route path="/pengajuan/add" element={isAuthenticated ? <Addpengajuan /> : <Navigate to="/login" />} />
      <Route path="/pengajuan/edit/:uuid" element={isAuthenticated ? <Editpengajuan /> : <Navigate to="/login" />} />
      <Route path="/pengajuan/detail/:uuid" element={isAuthenticated ? <Detailpengajuan /> : <Navigate to="/login" />} />
      <Route path="/pengajuan/riwayat" element={isAuthenticated ? <RiwayatPengajuan /> : <Navigate to="/login" />} />
      <Route path="/permintaan" element={isAuthenticated ? <Permintaan /> : <Navigate to="/login" />} />
      <Route path="/permintaan/pending" element={isAuthenticated ? <PendingPermintaan /> : <Navigate to="/login" />} />
      <Route path="/permintaan/borrowed" element={isAuthenticated ? <BorrowedPermintaan /> : <Navigate to="/login" />} />
      <Route path="/permintaan/returned" element={isAuthenticated ? <ReturnedPermintaan /> : <Navigate to="/login" />} />
      <Route path="/permintaan/edit/:uuid" element={isAuthenticated ? <EditPermintaan /> : <Navigate to="/login" />} />
      <Route path="/permintaan/detail/:uuid" element={isAuthenticated ? <DetailPermintaan /> : <Navigate to="/login" />} />
      <Route path="/return-pending/detail/:uuid" element={isAuthenticated ? <DetailReturnPending /> : <Navigate to="/login" />} />
      <Route path="/inspection/detail/:tripId" element={isAuthenticated ? <DetailInspection /> : <Navigate to="/login" />} />
      <Route path="/inspection/history" element={isAuthenticated ? <RiwayatInspeksi /> : <Navigate to="/login" />} />
      <Route path="/return/history" element={isAuthenticated ? <RiwayatReturn /> : <Navigate to="/login" />} />
      <Route path="/notifications/detail/:uuid" element={isAuthenticated ? <DetailPermintaan /> : <Navigate to="/login" />} />
      <Route path="/reimburse/detail/:uuid" element={isAuthenticated ? <DetailReimburse /> : <Navigate to="/login" />} />
      <Route path="/reimburse/history" element={isAuthenticated ? <ReimburseHistory /> : <Navigate to="/login" />} />
      <Route path="/wallet/history" element={isAuthenticated ? <WalletHistory /> : <Navigate to="/login" />} />
      <Route path="/wallet/expense/new" element={isAuthenticated ? <WalletForm /> : <Navigate to="/login" />} />
      <Route path="/wallet/expense/detail/:uuid" element={isAuthenticated ? <DetailWalletPengeluaran /> : <Navigate to="/login" />} />
      <Route path="/wallet/topup/detail/:id" element={isAuthenticated ? <DetailWalletTopup /> : <Navigate to="/login" />} />
      <Route path="/finance/advance" element={isAuthenticated ? <FinanceAdvance /> : <Navigate to="/login" />} />
      <Route path="/advance/detail/:uuid" element={isAuthenticated ? <DetailAdvance /> : <Navigate to="/login" />} />
      <Route path="/riwayat-notifikasi" element={isAuthenticated ? <RiwayatNotifikasi /> : <Navigate to="/login" />} />
      <Route path="/riwayat-message" element={isAuthenticated ? <RiwayatMessage /> : <Navigate to="/login" />} />
      <Route path="/setting-kop-surat" element={isAuthenticated ? <SettingKopSurat /> : <Navigate to="/login" />} />
      <Route path="/" element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} />} />
    </Routes>
  )
}

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  )
}

export default App
