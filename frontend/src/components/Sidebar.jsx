import React, { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { logout } from "../features/authSlice";
import { useNavigate, useLocation } from "react-router-dom";
import useSocket from "../hooks/useSocket";
import { apiUrl } from "../utils/apiBase";
import {
  FaChevronDown,
  FaChevronRight,
  FaUsers,
  FaCar,
  FaHourglassHalf,
  FaPaperPlane,
  FaUserCog,
  FaUser,
  FaTachometerAlt,
  FaSignOutAlt,
  FaMoneyBillWave,
  FaWallet,
} from "react-icons/fa";

const menuItems = [
  {
    title: "Pengguna",
    icon: FaUsers,
    permissions: ["users menu"],
    excludeRoles: ["Finance"],
    subItems: [
      {
        label: "Tambah Pengguna",
        path: "/users/add",
        permissions: ["create user"],
      },
      { label: "Data Pengguna", path: "/users", permissions: ["view users"] },
    ],
  },
  {
    title: "Jabatan",
    icon: FaUserCog,
    permissions: ["roles menu"],
    subItems: [
      {
        label: "Tambah Jabatan",
        path: "/jabatan/add",
        permissions: ["create role"],
      },
      { label: "Data Jabatan", path: "/jabatan", permissions: ["view roles"] },
    ],
  },
  {
    title: "Mobil",
    icon: FaCar,
    permissions: ["cars menu"],
    excludeRoles: ["Finance"],
    subItems: [
      {
        label: "Tambah Mobil",
        path: "/mobils/add",
        permissions: ["create car"],
      },
      { label: "Data Mobil", path: "/mobils", permissions: ["view cars"] },
    ],
  },
  {
    title: "Permintaan",
    icon: FaHourglassHalf,
    permissions: ["view request"],
    excludeRoles: ["Cars Coordinator"],
    subItems: [
      {
        label: "Semua Permintaan",
        path: "/permintaan",
        permissions: ["view request"],
      },
      {
        label: "Pending",
        path: "/permintaan/pending",
        permissions: ["view request"],
      },
      {
        label: "Borrowed",
        path: "/permintaan/borrowed",
        permissions: ["view request"],
      },
      {
        label: "Returned",
        path: "/permintaan/returned",
        permissions: ["view request"],
      },
    ],
  },
  {
    title: "Pengajuan",
    icon: FaPaperPlane,
    permissions: ["my request menu"],
    subItems: [
      { label: "Pengajuan Saya", path: "/pengajuan" },
      {
        label: "Riwayat Reimburse",
        path: "/reimburse/history",
        roles: ["Employee"],
      },
      { label: "Riwayat Wallet", path: "/wallet/history", roles: ["Employee"] },
    ],
  },
  {
    title: "Finance",
    icon: FaMoneyBillWave,
    permissions: [],
    roles: ["Finance", "Human Resource Development", "Superadmin", "Administrator"],
    subItems: [
      {
        label: "Riwayat Reimburse",
        path: "/reimburse/history",
        roles: ["Finance", "Human Resource Development", "Superadmin", "Administrator"],
      },
      { 
        label: "Riwayat Wallet", 
        path: "/wallet/history", 
        roles: ["Finance", "Human Resource Development", "Superadmin", "Administrator"] 
      },
    ],
  },
  {
    title: "Kordinator Mobil",
    icon: FaUserCog,
    permissions: ["car coordinators menu"],
    subItems: [
      { label: "Data Pengemudi", path: "/pengemudi" },
      {
        label: "Riwayat Inspeksi",
        path: "/inspection/history",
        roles: ["Cars Coordinator", "Human Resource Development", "Superadmin", "Administrator"],
      },
      {
        label: "Riwayat Return",
        path: "/return/history",
        roles: ["Cars Coordinator", "Human Resource Development", "Superadmin", "Administrator"],
      },
    ],
  },
  {
    title: "Pengemudi",
    icon: FaUser,
    permissions: ["drivers menu"],
    subItems: [
      {
        label: "Perjalanan",
        path: "/pengemudi/data",
        roles: ["Superadmin", "Human Resource Development", "Administrator"],
      },
      {
        label: "Riwayat Inspeksi",
        path: "/driver/inspection/history",
        roles: ["Driver"],
      },
      {
        label: "Riwayat Return",
        path: "/driver/return/history",
        roles: ["Driver"],
      },
      {
        label: "Riwayat Reimburse",
        path: "/reimburse/history",
        roles: ["Driver"],
      },
      {
        label: "Riwayat Wallet",
        path: "/wallet/history",
        roles: ["Driver"],
      },
    ],
  },
  {
    title: "Setting Kop Surat",
    icon: FaUserCog,
    path: "/setting-kop-surat",
    permissions: ["edit letterhead settings"],
    roles: ["Superadmin", "Human Resource Development", "Administrator"],
  },
];

const Sidebar = ({ onClose }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { permissions, role, user } = useSelector((state) => state.auth);
  const [openMenus, setOpenMenus] = useState({});
  const [pendingCount, setPendingCount] = useState(0);
  const isReimburseRoute = (pathname) =>
    pathname === "/reimburse/history" ||
    pathname.startsWith("/reimburse/detail/");
  const isFinanceReimburseRoute = (pathname, role) =>
    (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator") &&
    (pathname === "/reimburse/history" ||
      pathname.startsWith("/reimburse/detail/"));
  const isFinanceAdvanceRoute = (pathname, role) =>
    role === "Finance" &&
    (pathname === "/finance/advance" ||
      pathname.startsWith("/finance/advance/"));
  const isAdvanceDetailRoute = (pathname) =>
    pathname.startsWith("/advance/detail/");
  const isWalletRoute = (pathname) =>
    pathname === "/wallet/history" ||
    pathname === "/wallet/expense/new" ||
    pathname.startsWith("/wallet/topup/detail/") ||
    pathname.startsWith("/wallet/expense/detail/");
  const isInspectionRoute = (pathname, role) =>
    pathname === "/inspection/history" ||
    (role !== "Driver" && pathname.startsWith("/inspection/detail/"));
  const isDriverInspectionRoute = (pathname, role) =>
    pathname === "/driver/inspection/history" ||
    pathname.startsWith("/driver/inspection/history/") ||
    (role === "Driver" && pathname.startsWith("/inspection/detail/"));
  const isReturnRoute = (pathname) =>
    pathname === "/return/history" ||
    pathname.startsWith("/return-pending/detail/");
  const isDriverReturnRoute = (pathname, role) =>
    role === "Driver" &&
    (pathname === "/driver/return/history" ||
      pathname.startsWith("/driver/return/history/") ||
      pathname.startsWith("/return-pending/detail/"));
  const isFinanceRoute = (pathname, role) =>
    (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator") &&
    (pathname === "/reimburse/history" ||
      pathname.startsWith("/reimburse/detail/") ||
      pathname === "/wallet/history" ||
      pathname.startsWith("/wallet/topup/detail/") ||
      pathname.startsWith("/wallet/expense/detail/") ||
      isAdvanceDetailRoute(pathname) ||
      pathname === "/finance/advance" ||
      pathname.startsWith("/finance/advance/"));

  // Use the existing useSocket hook
  const userRole = role || "Human Resource Development";
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);

  useEffect(() => {
    const initialOpenMenus = {};
    menuItems.forEach((menu) => {
      if (
        menu.subItems && menu.subItems.length > 0 && menu.subItems.some((sub) => {
          // Special handling for /pengemudi path to distinguish between Kordinator Mobil and Pengemudi menus
          if (sub.path === "/pengemudi") {
            // Kordinator Mobil menu: open when on /pengemudi path
            if (
              menu.title === "Kordinator Mobil" &&
              (location.pathname === "/pengemudi" ||
                location.pathname.startsWith("/pengemudi/detail"))
            ) {
              return true;
            }
            // Pengemudi menu: open for Driver role OR admin on Dashboard Pengemudi
            if (menu.title === "Pengemudi") {
              // Driver: on /pengemudi path or reimburse pages
              if (role === "Driver") {
                if (
                  (location.pathname === "/pengemudi" ||
                    location.pathname.startsWith("/pengemudi/detail")) &&
                  location.pathname !== "/dashboardpengemudi"
                ) {
                  return true;
                }
                if (
                  location.pathname === "/reimburse/history" ||
                  location.pathname.startsWith("/reimburse/detail/")
                ) {
                  return true;
                }
                if (isWalletRoute(location.pathname)) {
                  return true;
                }
              }
              // Admin: on /dashboardpengemudi path
              const isAdmin =
                role === "Superadmin" ||
                role === "Human Resource Development" ||
                role === "Administrator";
              if (isAdmin && location.pathname === "/dashboardpengemudi") {
                return true;
              }
            }
            return false;
          }

          // Special handling for /pengemudi/data path (Data Pengemudi for Admin)
          if (sub.path === "/pengemudi/data" && menu.title === "Pengemudi") {
            return location.pathname === "/pengemudi/data" || location.pathname.startsWith("/pengemudi/data/detail/");
          }

          // Special handling for reimburse/history - open menu based on menu title and role
          if (sub.path === "/reimburse/history" && isReimburseRoute(location.pathname)) {
            // For Finance menu: open when role is Finance, HRD, Superadmin, or Administrator
            if (menu.title === "Finance") {
              const isFinanceOrAdmin = role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator";
              if (isFinanceOrAdmin) {
                // Check if submenu has role restriction, if yes, verify role matches
                if (!sub.roles || sub.roles.includes(role)) {
                  return true;
                }
              }
            }
            // For Pengajuan menu: open only for Employee role
            if (menu.title === "Pengajuan") {
              if (role === "Employee") {
                // Check if submenu has role restriction, if yes, verify role matches
                if (!sub.roles || sub.roles.includes(role)) {
                  return true;
                }
              }
            }
            // For Pengemudi menu: open only for Driver role
            if (menu.title === "Pengemudi") {
              if (role === "Driver") {
                // Check if submenu has role restriction, if yes, verify role matches
                if (!sub.roles || sub.roles.includes(role)) {
                  return true;
                }
              }
            }
            // Return false to prevent other menus from opening
            return false;
          }
          // Special handling for wallet/history - open menu based on menu title and role
          if (sub.path === "/wallet/history" && isWalletRoute(location.pathname)) {
            // For Finance menu: open when role is Finance, HRD, Superadmin, or Administrator
            if (menu.title === "Finance") {
              const isFinanceOrAdmin = role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator";
              if (isFinanceOrAdmin) {
                // Check if submenu has role restriction, if yes, verify role matches
                if (!sub.roles || sub.roles.includes(role)) {
                  return true;
                }
              }
            }
            // For Pengajuan menu: open only for Employee role
            if (menu.title === "Pengajuan") {
              if (role === "Employee") {
                // Check if submenu has role restriction, if yes, verify role matches
                if (!sub.roles || sub.roles.includes(role)) {
                  return true;
                }
              }
            }
            // For Pengemudi menu: open only for Driver role
            if (menu.title === "Pengemudi") {
              if (role === "Driver") {
                // Check if submenu has role restriction, if yes, verify role matches
                if (!sub.roles || sub.roles.includes(role)) {
                  return true;
                }
              }
            }
            // Return false to prevent other menus from opening
            return false;
          }

          // Special handling for advance detail - open menu when on advance detail page
          if (isAdvanceDetailRoute(location.pathname)) {
            // For Employee: active when on advance detail page (from wallet history or advance request)
            if (
              role === "Employee" &&
              (sub.path === "/wallet/history" || menu.title === "Pengajuan")
            ) {
              return true;
            }
            // For Driver: active when on advance detail page (from wallet history)
            if (
              role === "Driver" &&
              (sub.path === "/wallet/history" || menu.title === "Pengemudi")
            ) {
              return true;
            }
            // For Finance/Admin: active when on advance detail page (from Finance menu)
            const isFinanceOrAdmin = role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator";
            if (isFinanceOrAdmin && menu.title === "Finance") {
              return true;
            }
          }

          // Special handling for inspection/history - open menu when on inspection pages
          if (
            sub.path === "/inspection/history" &&
            isInspectionRoute(location.pathname, role)
          ) {
            return true;
          }
          if (
            sub.path === "/driver/inspection/history" &&
            isDriverInspectionRoute(location.pathname, role)
          ) {
            return true;
          }

          // Special handling for return/history - open menu when on return pages
          if (
            sub.path === "/return/history" &&
            isReturnRoute(location.pathname)
          ) {
            return true;
          }
          if (
            sub.path === "/driver/return/history" &&
            isDriverReturnRoute(location.pathname, role)
          ) {
            return true;
          }

          // Special handling for finance advance - open menu when on finance advance pages
          if (
            sub.path === "/finance/advance" &&
            isFinanceAdvanceRoute(location.pathname, role)
          ) {
            return true;
          }

          // Handle adminPath for Dashboard Pengemudi
          if (
            sub.adminPath &&
            sub.adminPath === location.pathname &&
            (role === "Superadmin" ||
              role === "Human Resource Development" ||
              role === "Administrator")
          ) {
            return true;
          }

          // Check if location.pathname starts with sub.path or matches edit/detail subpaths
          // IMPORTANT: Skip generic check for paths that are handled by special handling above
          // to prevent wrong menu from opening (e.g., Pengajuan menu opening for Finance routes)
          const isSpecialHandledPath = 
            sub.path === "/reimburse/history" || 
            sub.path === "/wallet/history";
          
          if (!isSpecialHandledPath && sub.path === location.pathname) {
            return true;
          }
          if (
            sub.path === "/users" &&
            location.pathname.startsWith("/users/edit")
          )
            return true;
          if (
            sub.path === "/users" &&
            location.pathname.startsWith("/users/detail")
          )
            return true;
          if (
            sub.path === "/mobils" &&
            location.pathname.startsWith("/mobils/edit")
          )
            return true;
          if (
            sub.path === "/mobils" &&
            location.pathname.startsWith("/mobils/detail")
          )
            return true;
          if (
            sub.path === "/jabatan" &&
            location.pathname.startsWith("/jabatan/edit")
          )
            return true;
          if (
            sub.path === "/jabatan" &&
            location.pathname.startsWith("/jabatan/detail")
          )
            return true;
          if (
            sub.path === "/jabatan" &&
            location.pathname.startsWith("/jabatan/user-permissions")
          )
            return true;
          if (
            sub.path === "/pengajuan" &&
            location.pathname.startsWith("/pengajuan/edit")
          )
            return true;
          if (
            sub.path === "/pengajuan" &&
            location.pathname.startsWith("/pengajuan/detail")
          )
            return true;
          if (
            sub.path === "/pengajuan" &&
            location.pathname === "/pengajuan/add"
          )
            return true;
          if (
            sub.path === "/permintaan" &&
            location.pathname.startsWith("/permintaan/edit")
          )
            return true;
          if (
            sub.path === "/permintaan" &&
            location.pathname.startsWith("/permintaan/detail")
          )
            return true;
          if (
            sub.path === "/dashboardpengemudi" &&
            location.pathname.startsWith("/pengemudi/detail")
          )
            return true;

          // Only open for Admin when on Dashboard Pengemudi
          if (
            sub.adminPath === "/dashboardpengemudi" &&
            location.pathname === "/dashboardpengemudi" &&
            (role === "Superadmin" ||
              role === "Human Resource Development" ||
              role === "Administrator")
          )
            return true;

          return false;
        })
      ) {
        initialOpenMenus[menu.title] = true;
      }
    });
    setOpenMenus(initialOpenMenus);
  }, [location.pathname, role]);

  // Fetch pending count
  const fetchPendingCount = async () => {
    try {
      const response = await fetch(
        apiUrl("/permintaan/count/pending"),
        {
          credentials: "include",
        }
      );
      if (response.ok) {
        const data = await response.json();
        // console.log('Pending count fetched:', data.count);
        setPendingCount(data.count || 0);
      } else {
        console.error("Failed to fetch pending count:", response.status);
      }
    } catch (error) {
      console.error("Error fetching pending count:", error);
    }
  };

  // Fetch initial pending count
  useEffect(() => {
    // console.log('Current role:', role);
    if (
      role === "Human Resource Development" ||
      role === "Superadmin" ||
      role === "Administrator"
    ) {
      // console.log('Role can view requests, fetching pending count...');
      fetchPendingCount();
    } else {
      // console.log('Role cannot view requests, skipping fetch');
    }
  }, [role]);

  // Setup WebSocket listeners for real-time updates
  useEffect(() => {
    if (!socket) {
      // console.log('❌ [Sidebar] No socket available');
      return;
    }
    if (
      role !== "Human Resource Development" &&
      role !== "Superadmin" &&
      role !== "Administrator"
    ) {
      // console.log('❌ [Sidebar] Role not allowed for pending count:', role);
      return;
    }

    // console.log('✅ [Sidebar] Setting up pendingRequestUpdate listener for role:', role);

    const handlePendingRequestUpdate = (data) => {
      // console.log('✅ [Sidebar] Pending request update received at:', new Date().toISOString());
      // console.log('✅ [Sidebar] Received data:', data);
      // console.log('✅ [Sidebar] Updating pending count to', data.count);
      setPendingCount(data.count || 0);
      // console.log('✅ [Sidebar] Pending count updated successfully');
    };

    socket.on("pendingRequestUpdate", handlePendingRequestUpdate);
    // console.log('✅ [Sidebar] Listener attached for pendingRequestUpdate');

    return () => {
      // console.log('🧹 [Sidebar] Cleaning up pendingRequestUpdate listener');
      socket.off("pendingRequestUpdate", handlePendingRequestUpdate);
    };
  }, [socket, role]);

  // Fallback polling every 5 seconds if WebSocket fails
  useEffect(() => {
    if (
      role !== "Human Resource Development" &&
      role !== "Superadmin" &&
      role !== "Administrator"
    ) {
      return;
    }

    const pollInterval = setInterval(() => {
      // console.log('⏰ [Sidebar] Polling for pending count update...');
      fetchPendingCount();
    }, 5000); // Poll every 5 seconds as fallback if WebSocket doesn't work

    return () => {
      clearInterval(pollInterval);
    };
  }, [role]);

  const handleLogout = () => {
    dispatch(logout());
    navigate("/login");
  };

  const toggleMenu = (menu) => {
    setOpenMenus((prev) => ({
      ...prev,
      [menu]: !prev[menu],
    }));
  };

  const hasPermission = (requiredPermissions) => {
    // Superadmin has full access to all menus
    if (role === "Superadmin") return true;
    if (!requiredPermissions || requiredPermissions.length === 0) return true;
    const hasPerm = requiredPermissions.some((perm) =>
      permissions.includes(perm)
    );
    // console.log('hasPermission check:', requiredPermissions, 'permissions:', permissions, 'result:', hasPerm);
    return hasPerm;
  };

  return (
    <div className="w-[248px] border-r-[1px] border-[#E5E7E9] h-screen lg:w-64 lg:h-screen bg-white overflow-y-auto">
      {/* Close button for mobile */}
      <button
        className="lg:hidden absolute top-2 right-2 p-2 rounded-md hover:bg-gray-200 z-50"
        onClick={() => {
          console.log("Close button clicked");
          if (onClose) onClose();
        }}
        aria-label="Close sidebar"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-6 w-6 text-gray-600"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
      <div className="mt-2">
        <div className="m-4 border-b-[2px] border-[#E5E7E9] w-[200px] mt-1">
          <div className="flex">
            <img
              src="/assets/logo.jpg"
              alt="logo"
              className="w-[65px] ml-[10px]"
            />
            <div className="flex-1">
              <p className="text-[12px] mt-5 font-semibold">PT MALAKA UTAMA</p>
            </div>
          </div>
        </div>
      </div>
      <nav className="mt-4">
        <ul>
          <li
            className={`ml-4 h-[40px] w-[216px] text-sm font-semibold hover:bg-[#2671D9] hover:text-white rounded-[8px] cursor-pointer flex items-center group ${
              (location.pathname === "/dashboard" ||
                location.pathname === "/dashboardemployee" ||
                location.pathname === "/dashboardkordinator" ||
                (location.pathname === "/dashboardfinance" &&
                  !(
                    role === "Finance" &&
                    (location.pathname.startsWith("/reimburse/") ||
                      location.pathname === "/reimburse/history" ||
                      location.pathname === "/finance/advance" ||
                      isAdvanceDetailRoute(location.pathname) ||
                      isWalletRoute(location.pathname))
                  )) ||
                location.pathname === "/driver/history" ||
                (role === "Driver" &&
                  location.pathname.startsWith("/permintaan/detail/")) ||
                (role === "Driver" &&
                  location.pathname === "/dashboardpengemudi") ||
                location.pathname === "/riwayat-notifikasi" ||
                location.pathname === "/riwayat-message") &&
                !(
                role === "Finance" &&
                (location.pathname.startsWith("/reimburse/") ||
                  location.pathname === "/reimburse/history" ||
                  location.pathname === "/finance/advance" ||
                  (isAdvanceDetailRoute(location.pathname) &&
                    role !== "Finance") ||
                  isWalletRoute(location.pathname))
              ) &&
              !(isAdvanceDetailRoute(location.pathname) && role !== "Finance")
                ? "bg-[#2671D9] text-white"
                : ""
            }`}
            onClick={() => {
              if (onClose) onClose();
              // Navigate based on role
              if (role === "Driver") {
                navigate("/dashboardpengemudi");
              } else if (role === "Finance") {
                navigate("/dashboardfinance");
              } else if (role === "Cars Coordinator") {
                navigate("/dashboardkordinator");
              } else {
                navigate("/dashboard");
              }
            }}
          >
            <FaTachometerAlt
              className={`ml-6 mr-2 w-4 h-3 group-hover:text-white ${
                (location.pathname === "/dashboard" ||
                  location.pathname === "/dashboardemployee" ||
                  location.pathname === "/dashboardkordinator" ||
                    (location.pathname === "/dashboardfinance" &&
                    !(
                      role === "Finance" &&
                      (location.pathname.startsWith("/reimburse/") ||
                        location.pathname === "/reimburse/history" ||
                        location.pathname === "/finance/advance" ||
                        isAdvanceDetailRoute(location.pathname) ||
                        isWalletRoute(location.pathname))
                    )) ||
                  location.pathname === "/driver/history" ||
                  (role === "Driver" &&
                    location.pathname.startsWith("/permintaan/detail/")) ||
                  (role === "Driver" &&
                    location.pathname === "/dashboardpengemudi") ||
                  location.pathname === "/riwayat-notifikasi" ||
                  location.pathname === "/riwayat-message") &&
                !(
                  role === "Finance" &&
                  (location.pathname.startsWith("/reimburse/") ||
                    location.pathname === "/reimburse/history" ||
                    location.pathname === "/finance/advance" ||
                    (isAdvanceDetailRoute(location.pathname) &&
                      role !== "Finance") ||
                    isWalletRoute(location.pathname))
                ) &&
                !(isAdvanceDetailRoute(location.pathname) && role !== "Finance")
                  ? "text-white"
                  : "text-[#2671D9]"
              }`}
            />
            Dashboard
          </li>
          {/* Top Up Saldo Menu - Only for Finance role (not Admin/HRD/Administrator) */}
          {role === "Finance" && (
            <li
              className={`ml-4 h-[40px] w-[216px] text-sm font-semibold hover:bg-[#2671D9] hover:text-white rounded-[8px] cursor-pointer flex items-center group ${
                location.pathname === "/finance/advance" ||
                isFinanceAdvanceRoute(location.pathname, role)
                  ? "bg-[#2671D9] text-white"
                  : ""
              }`}
              onClick={() => {
                if (onClose) onClose();
                navigate("/finance/advance");
              }}
            >
              <FaWallet
                className={`ml-6 mr-2 w-4 h-3 group-hover:text-white ${
                  location.pathname === "/finance/advance" ||
                  isFinanceAdvanceRoute(location.pathname, role)
                    ? "text-white"
                    : "text-[#2671D9]"
                }`}
              />
              Top Up Saldo
            </li>
          )}
          {menuItems.map((menu, index) => {
            // Check if menu has roles restriction
            if (menu.roles && !menu.roles.includes(role)) return null;
            if (!hasPermission(menu.permissions)) return null;
            if (menu.excludeRoles && menu.excludeRoles.includes(role))
              return null;
            const isActive = menu.subItems && menu.subItems.length > 0 && menu.subItems.some((sub) => {
              // Check if sub item has roles restriction and current user role matches
              if (sub.roles && !sub.roles.includes(role)) {
                return false;
              }

              // Special handling for /pengemudi path to distinguish between Kordinator Mobil and Pengemudi menus
              if (sub.path === "/pengemudi") {
                // Kordinator Mobil menu: active when menu title is "Kordinator Mobil"
                if (
                  menu.title === "Kordinator Mobil" &&
                  (location.pathname === "/pengemudi" ||
                    location.pathname.startsWith("/pengemudi/detail"))
                ) {
                  return true;
                }
                // Pengemudi menu: active for Driver role OR admin on Dashboard Pengemudi
                if (menu.title === "Pengemudi") {
                  // Driver: on /pengemudi path
                  if (
                    role === "Driver" &&
                    (location.pathname === "/pengemudi" ||
                      location.pathname.startsWith("/pengemudi/detail")) &&
                    location.pathname !== "/dashboardpengemudi"
                  ) {
                    return true;
                  }
                  // Admin: on /dashboardpengemudi path (via adminPath)
                  const isAdmin =
                    role === "Superadmin" ||
                    role === "Human Resource Development" ||
                    role === "Administrator";
                  if (isAdmin && location.pathname === "/dashboardpengemudi") {
                    return true;
                  }
                }
                return false;
              }

              // Special handling for /pengemudi/data path (Data Pengemudi for Admin)
              if (sub.path === "/pengemudi/data" && menu.title === "Pengemudi") {
                return location.pathname === "/pengemudi/data" || location.pathname.startsWith("/pengemudi/data/detail/");
              }

              // Special handling for reimburse/history - also active when on detail page
              if (
                sub.path === "/reimburse/history" &&
                isReimburseRoute(location.pathname)
              ) {
                return true;
              }
              // Special handling for wallet/history - also active when on detail page
              if (
                sub.path === "/wallet/history" &&
                isWalletRoute(location.pathname)
              ) {
                return true;
              }
              // Special handling for advance detail - also active when on advance detail page
              if (isAdvanceDetailRoute(location.pathname)) {
                // For Employee: active when on advance detail page (from wallet history)
                if (role === "Employee" && sub.path === "/wallet/history") {
                  return true;
                }
                // For Driver: active when on advance detail page (from wallet history)
                if (role === "Driver" && sub.path === "/wallet/history") {
                  return true;
                }
                // For Finance/Admin: active when on advance detail page (from Finance menu - wallet or reimburse submenu)
                const isFinanceOrAdmin = role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator";
                if (isFinanceOrAdmin && menu.title === "Finance") {
                  // Both "Riwayat Wallet" and "Riwayat Reimburse" sub items should be active
                  if (sub.path === "/wallet/history" || sub.path === "/reimburse/history") {
                    return true;
                  }
                }
                // For Finance: active when on advance detail page (from reimburse menu)
                if (role === "Finance" && menu.title === "Reimburse") {
                  return true;
                }
              }
              if (
                sub.path === "/inspection/history" &&
                isInspectionRoute(location.pathname, role)
              ) {
                return true;
              }
              if (
                sub.path === "/driver/inspection/history" &&
                isDriverInspectionRoute(location.pathname, role)
              ) {
                return true;
              }
              if (
                sub.path === "/return/history" &&
                isReturnRoute(location.pathname)
              ) {
                return true;
              }
              if (
                sub.path === "/driver/return/history" &&
                isDriverReturnRoute(location.pathname, role)
              ) {
                return true;
              }

              // Handle adminPath for Dashboard Pengemudi
              if (
                sub.adminPath &&
                sub.adminPath === location.pathname &&
                (role === "Superadmin" ||
                  role === "Human Resource Development" ||
                  role === "Administrator")
              ) {
                return true;
              }

              // Check if location.pathname starts with sub.path or matches edit/detail subpaths
              if (sub.path === location.pathname) return true;

              // Special handling for reimburse/history - also active when on detail page
              if (
                sub.path === "/reimburse/history" &&
                isReimburseRoute(location.pathname)
              ) {
                return true;
              }

              if (
                sub.path === "/users" &&
                location.pathname.startsWith("/users/edit")
              )
                return true;
              if (
                sub.path === "/users" &&
                location.pathname.startsWith("/users/detail")
              )
                return true;
              if (
                sub.path === "/mobils" &&
                location.pathname.startsWith("/mobils/edit")
              )
                return true;
              if (
                sub.path === "/mobils" &&
                location.pathname.startsWith("/mobils/detail")
              )
                return true;
              if (
                sub.path === "/jabatan" &&
                location.pathname.startsWith("/jabatan/edit")
              )
                return true;
              if (
                sub.path === "/jabatan" &&
                location.pathname.startsWith("/jabatan/detail")
              )
                return true;
              if (
                sub.path === "/jabatan" &&
                location.pathname.startsWith("/jabatan/user-permissions")
              )
                return true;
              if (
                sub.path === "/pengajuan" &&
                location.pathname.startsWith("/pengajuan/edit")
              )
                return true;
              if (
                sub.path === "/pengajuan" &&
                location.pathname.startsWith("/pengajuan/detail")
              )
                return true;
              if (
                sub.path === "/pengajuan/riwayat" &&
                location.pathname === "/pengajuan/riwayat"
              )
                return true;
              if (
                sub.path === "/pengajuan" &&
                location.pathname === "/pengajuan/add"
              )
                return true;
              if (
                sub.path === "/permintaan" &&
                location.pathname.startsWith("/permintaan/edit")
              )
                return true;
              if (
                sub.path === "/permintaan" &&
                location.pathname.startsWith("/permintaan/detail")
              )
                return true;
              if (
                sub.path === "/dashboardpengemudi" &&
                location.pathname.startsWith("/pengemudi/detail")
              )
                return true;

              return false;
            });
            // Check if menu has sub items
            if (!menu.subItems || menu.subItems.length === 0) {
              // Menu without sub items (like Pengemudi)
              // Determine if this menu is active
              let isMenuActive = false;
              if (menu.title === "Pengemudi") {
                // Active based on role and current path
                const isAdmin =
                  role === "Superadmin" ||
                  role === "Human Resource Development" ||
                  role === "Administrator";
                if (isAdmin) {
                  // Admin: active when on Dashboard Pengemudi or Perjalanan pages
                  isMenuActive = 
                    location.pathname === "/dashboardpengemudi" ||
                    location.pathname === "/pengemudi/data" ||
                    location.pathname.startsWith("/pengemudi/data/detail/");
                } else if (role === "Driver") {
                  // Driver: active when on Data Saya, detail pages, or reimburse pages
                  isMenuActive =
                    location.pathname === "/pengemudi" ||
                    location.pathname.startsWith("/pengemudi/detail") ||
                    location.pathname === "/reimburse/history" ||
                    location.pathname.startsWith("/reimburse/detail/") ||
                    isDriverInspectionRoute(location.pathname, role);
                }
              } else if (menu.title === "Pengajuan") {
                // Active when on pengajuan pages, reimburse pages, wallet pages, or advance detail (for Employee)
                isMenuActive =
                  location.pathname === "/pengajuan" ||
                  location.pathname === "/pengajuan/riwayat" ||
                  (role === "Employee" &&
                    (location.pathname === "/reimburse/history" ||
                      location.pathname.startsWith("/reimburse/detail/"))) ||
                  (role === "Employee" && isWalletRoute(location.pathname)) ||
                  (role === "Employee" &&
                    isAdvanceDetailRoute(location.pathname)) ||
                  location.pathname.startsWith("/pengajuan/") ||
                  (role === "Employee" &&
                    (location.pathname === "/reimburse/history" ||
                      location.pathname.startsWith("/reimburse/detail/")));
              } else if (menu.title === "Finance") {
                // Active for Finance, HRD, Superadmin, and Administrator on reimburse history/detail, wallet history, or advance detail pages
                const isFinanceOrAdmin = role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator";
                isMenuActive = 
                  isFinanceOrAdmin && isFinanceRoute(location.pathname, role);
              } else if (menu.title === "Kordinator Mobil") {
                // Active for coordinator, HRD, Superadmin, and Administrator on driver data, inspection history/detail, and return history/detail pages
                const isCoordinatorOrAdmin = role === "Cars Coordinator" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator";
                isMenuActive =
                  location.pathname === "/pengemudi" ||
                  location.pathname.startsWith("/pengemudi/detail") ||
                  (isCoordinatorOrAdmin &&
                    (isInspectionRoute(location.pathname, role) ||
                      isReturnRoute(location.pathname)));
              } else if (menu.title === "Pengemudi") {
                // Active for Driver on inspection history, return history, reimburse history, or wallet history pages
                isMenuActive =
                  isDriverInspectionRoute(location.pathname, role) ||
                  isDriverReturnRoute(location.pathname, role) ||
                  (role === "Driver" &&
                    (location.pathname === "/reimburse/history" ||
                      location.pathname.startsWith("/reimburse/detail/"))) ||
                  (role === "Driver" && isWalletRoute(location.pathname));
              } else if (menu.title === "Setting Kop Surat") {
                // Active when on /setting-kop-surat path
                isMenuActive = location.pathname === "/setting-kop-surat";
              } else {
                // For other menus, check if current path matches menu path
                isMenuActive =
                  location.pathname === menu.path ||
                  (menu.path && location.pathname.startsWith(menu.path + "/"));
              }

              return (
                <li key={index}>
                  <div
                    className={`mt-2 ml-4 h-[40px] w-[216px] text-sm font-semibold hover:bg-[#2671D9] hover:text-white rounded-[8px] cursor-pointer flex items-center group ${
                      isMenuActive ? "bg-[#2671D9] text-white" : ""
                    }`}
                    onClick={() => {
                      if (onClose) onClose();
                      if (menu.title === "Pengemudi") {
                        // Navigate based on role
                        const isAdmin =
                          role === "Superadmin" ||
                          role === "Human Resource Development" ||
                          role === "Administrator";
                        if (isAdmin) {
                          // Admin: navigate to Dashboard Pengemudi
                          navigate("/dashboardpengemudi");
                        } else if (role === "Driver") {
                          // Driver: navigate to Data Saya (Pengemudi.jsx)
                          navigate("/pengemudi");
                        }
                      } else if (menu.path) {
                        // Navigate to menu path for other menus
                        navigate(menu.path);
                      }
                    }}
                  >
                    <menu.icon
                      className={`ml-6 mr-2 w-4 h-3 group-hover:text-white ${
                        isMenuActive ? "text-white" : "text-[#2671D9]"
                      }`}
                    />
                    {menu.title}
                  </div>
                </li>
              );
            }

            // Menu with sub items (existing logic)
            return (
              <li key={index}>
                <div
                  className={`mt-2 ml-4 h-[40px] w-[216px] text-sm font-semibold hover:bg-[#2671D9] hover:text-white rounded-[8px] cursor-pointer flex justify-between items-center group ${
                    isActive ? "bg-[#2671D9] text-white" : ""
                  }`}
                  onClick={() => toggleMenu(menu.title)}
                >
                  <div className="flex items-center">
                    <menu.icon
                      className={`ml-6 mr-2 w-4 h-3 group-hover:text-white ${
                        isActive ? "text-white" : "text-[#2671D9]"
                      }`}
                    />
                    {menu.title}
                    {menu.title === "Permintaan" && pendingCount > 0 && (
                      <span className="ml-2 px-2 py-1 rounded-full text-xs font-semibold bg-orange-500 text-white min-w-[20px] text-center">
                        {pendingCount}
                      </span>
                    )}
                  </div>
                  {openMenus[menu.title] ? (
                    <FaChevronDown
                      className={`group-hover:text-white mr-4 mt-1 ${
                        isActive ? "text-white" : "text-[#2671D9]"
                      }`}
                    />
                  ) : (
                    <FaChevronRight
                      className={`group-hover:text-white mr-4 mt-1 ${
                        isActive ? "text-white" : "text-[#2671D9]"
                      }`}
                    />
                  )}
                </div>
                {openMenus[menu.title] && (
                  <ul className="ml-4 mt-1">
                    {menu.subItems.map((sub, subIndex) => {
                      // Check if sub item has roles restriction
                      if (sub.roles && !sub.roles.includes(role)) {
                        return null;
                      }

                      if (!hasPermission(sub.permissions)) return null;

                      // Special handling for special paths
                      let isSubActive = false;

                      // Handle /pengemudi path
                      if (sub.path === "/pengemudi") {
                        // For Kordinator Mobil menu submenu
                        if (menu.title === "Kordinator Mobil") {
                          isSubActive =
                            location.pathname === "/pengemudi" ||
                            location.pathname.startsWith("/pengemudi/detail");
                        }
                        // For Pengemudi menu submenu
                        else if (menu.title === "Pengemudi") {
                          // Driver: on /pengemudi path
                          if (role === "Driver") {
                            isSubActive =
                              (location.pathname === "/pengemudi" ||
                                location.pathname.startsWith(
                                  "/pengemudi/detail"
                                )) &&
                              location.pathname !== "/dashboardpengemudi";
                          }
                          // Admin: on /dashboardpengemudi path
                          const isAdmin =
                            role === "Superadmin" ||
                            role === "Human Resource Development" ||
                            role === "Administrator";
                          if (
                            isAdmin &&
                            location.pathname === "/dashboardpengemudi"
                          ) {
                            isSubActive = true;
                          }
                        }
                      }
                      // Handle /pengemudi/data path (Data Pengemudi for Admin)
                      else if (sub.path === "/pengemudi/data") {
                        isSubActive = 
                          location.pathname === "/pengemudi/data" ||
                          location.pathname.startsWith("/pengemudi/data/detail/");
                      }
                      // Handle adminPath (Dashboard Pengemudi)
                      else if (sub.adminPath) {
                        const isAdmin =
                          role === "Superadmin" ||
                          role === "Human Resource Development" ||
                          role === "Administrator";
                        if (isAdmin && sub.adminPath === location.pathname) {
                          isSubActive = true;
                        }
                      }
                      // Check generic path matching
                      else {
                        isSubActive = sub.path === location.pathname;

                        // Special handling for reimburse/history - also active when on detail page
                        if (sub.path === "/reimburse/history") {
                          // For Finance/Admin roles, use Finance-specific route check
                          const isFinanceOrAdmin = role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator";
                          if (
                            isFinanceOrAdmin &&
                            isFinanceReimburseRoute(location.pathname, role)
                          ) {
                            isSubActive = true;
                          }
                          // For other roles (Driver, Employee), use general route check
                          else if (
                            !isFinanceOrAdmin &&
                            isReimburseRoute(location.pathname)
                          ) {
                            isSubActive = true;
                          }
                        }
                        // Special handling for wallet/history - also active when on detail page
                        if (
                          sub.path === "/wallet/history" &&
                          isWalletRoute(location.pathname)
                        ) {
                          isSubActive = true;
                        }
                        // Special handling for advance detail - also active when on advance detail page
                        if (isAdvanceDetailRoute(location.pathname)) {
                          // For Employee: "Riwayat Wallet" sub item active when on advance detail page
                          if (
                            role === "Employee" &&
                            sub.path === "/wallet/history"
                          ) {
                            isSubActive = true;
                          }
                          // For Driver: "Riwayat Wallet" sub item active when on advance detail page
                          if (
                            role === "Driver" &&
                            sub.path === "/wallet/history"
                          ) {
                            isSubActive = true;
                          }
                          // For Finance/Admin: "Riwayat Wallet" sub item active when on advance detail page
                          const isFinanceOrAdmin = role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator";
                          if (
                            isFinanceOrAdmin &&
                            sub.path === "/wallet/history"
                          ) {
                            isSubActive = true;
                          }
                        }
                        // Special handling for inspection/history - also active when on detail page
                        if (
                          sub.path === "/inspection/history" &&
                          isInspectionRoute(location.pathname, role)
                        ) {
                          isSubActive = true;
                        }
                        if (
                          sub.path === "/driver/inspection/history" &&
                          isDriverInspectionRoute(location.pathname, role)
                        ) {
                          isSubActive = true;
                        }
                        if (
                          sub.path === "/driver/return/history" &&
                          isDriverReturnRoute(location.pathname, role)
                        ) {
                          isSubActive = true;
                        }
                        // Special handling for return/history - also active when on detail page
                        if (
                          sub.path === "/return/history" &&
                          isReturnRoute(location.pathname)
                        ) {
                          isSubActive = true;
                        }
                        // Special handling for advance detail - also active when on detail page
                        if (
                          sub.title === "Dana Advance" &&
                          isAdvanceDetailRoute(location.pathname)
                        ) {
                          isSubActive = true;
                        }

                        // Check if sub item has roles restriction
                        if (sub.roles && !sub.roles.includes(role)) {
                          isSubActive = false;
                        }
                      }

                      if (!isSubActive) {
                        // Special handling for reimburse/history - also active when on detail page
                        if (sub.path === "/reimburse/history") {
                          // For Finance/Admin roles, use Finance-specific route check
                          const isFinanceOrAdmin = role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator";
                          if (
                            isFinanceOrAdmin &&
                            isFinanceReimburseRoute(location.pathname, role)
                          ) {
                            isSubActive = true;
                          }
                          // For other roles (Driver, Employee), use general route check
                          else if (
                            !isFinanceOrAdmin &&
                            isReimburseRoute(location.pathname)
                          ) {
                            isSubActive = true;
                          }
                        }
                        // Special handling for wallet/history - also active when on detail page
                        if (
                          sub.path === "/wallet/history" &&
                          isWalletRoute(location.pathname)
                        ) {
                          isSubActive = true;
                        }
                        // Special handling for advance detail - also active when on advance detail page
                        if (isAdvanceDetailRoute(location.pathname)) {
                          // For Employee: "Riwayat Wallet" sub item active when on advance detail page
                          if (
                            role === "Employee" &&
                            sub.path === "/wallet/history"
                          ) {
                            isSubActive = true;
                          }
                          // For Driver: "Riwayat Wallet" sub item active when on advance detail page
                          if (
                            role === "Driver" &&
                            sub.path === "/wallet/history"
                          ) {
                            isSubActive = true;
                          }
                          // For Finance/Admin: "Riwayat Wallet" sub item active when on advance detail page
                          const isFinanceOrAdmin = role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator";
                          if (
                            isFinanceOrAdmin &&
                            sub.path === "/wallet/history"
                          ) {
                            isSubActive = true;
                          }
                        }
                        if (
                          sub.path === "/inspection/history" &&
                          isInspectionRoute(location.pathname, role)
                        ) {
                          isSubActive = true;
                        }
                        if (
                          sub.path === "/driver/inspection/history" &&
                          isDriverInspectionRoute(location.pathname, role)
                        ) {
                          isSubActive = true;
                        }
                        if (
                          sub.path === "/return/history" &&
                          isReturnRoute(location.pathname)
                        ) {
                          isSubActive = true;
                        }
                        if (
                          sub.path === "/driver/return/history" &&
                          isDriverReturnRoute(location.pathname, role)
                        ) {
                          isSubActive = true;
                        }
                        if (
                          sub.path === "/finance/advance" &&
                          isFinanceAdvanceRoute(location.pathname, role)
                        ) {
                          isSubActive = true;
                        }
                        if (
                          sub.path === "/users" &&
                          location.pathname.startsWith("/users/edit")
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/users" &&
                          location.pathname.startsWith("/users/detail")
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/mobils" &&
                          location.pathname.startsWith("/mobils/edit")
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/mobils" &&
                          location.pathname.startsWith("/mobils/detail")
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/jabatan" &&
                          location.pathname.startsWith("/jabatan/edit")
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/jabatan" &&
                          location.pathname.startsWith("/jabatan/detail")
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/jabatan" &&
                          location.pathname.startsWith(
                            "/jabatan/user-permissions"
                          )
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/pengajuan" &&
                          location.pathname.startsWith("/pengajuan/edit")
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/pengajuan" &&
                          location.pathname.startsWith("/pengajuan/detail")
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/pengajuan" &&
                          location.pathname === "/pengajuan/add"
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/pengajuan/riwayat" &&
                          location.pathname === "/pengajuan/riwayat"
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/permintaan" &&
                          location.pathname.startsWith("/permintaan/edit")
                        )
                          isSubActive = true;
                        if (
                          sub.path === "/permintaan" &&
                          location.pathname.startsWith("/permintaan/detail")
                        )
                          isSubActive = true;
                      }
                      // Determine label and path based on role
                      const isAdmin =
                        role === "Superadmin" ||
                        role === "Human Resource Development" ||
                        role === "Administrator";
                      const displayLabel =
                        isAdmin && sub.adminLabel ? sub.adminLabel : sub.label;
                      const displayPath =
                        isAdmin && sub.adminPath ? sub.adminPath : sub.path;

                      return (
                        <li
                          key={subIndex}
                          className={`ml-6 mt-1 h-[32px] w-[190px] text-sm font-semibold hover:bg-[#2671D9] hover:text-white rounded-[8px] cursor-pointer flex items-center justify-between group ${
                            isSubActive ? "bg-[#2671D9] text-white" : ""
                          }`}
                          onClick={() => {
                            console.log(
                              "Menu item clicked:",
                              displayLabel,
                              displayPath
                            );
                            if (onClose) onClose();
                            navigate(displayPath);
                          }}
                        >
                          <span className="ml-6 group-hover:text-white">
                            {displayLabel}
                          </span>
                          {sub.label === "Pending" && pendingCount > 0 && (
                            <span className="px-2 py-1 rounded-full text-xs font-semibold bg-orange-500 text-white mr-4 min-w-[20px] text-center">
                              {pendingCount}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
          <li
            className="mt-2 ml-4 h-[40px] w-[216px] text-sm font-semibold hover:bg-[#2671D9] hover:text-white rounded-[8px] cursor-pointer flex items-center group"
            onClick={() => {
              if (onClose) onClose();
              handleLogout();
            }}
          >
            <FaSignOutAlt className="ml-6 mr-2 w-4 h-3 group-hover:text-white text-[#2671D9]" />
            Logout
          </li>
        </ul>
      </nav>
    </div>
  );
};

export default Sidebar;
