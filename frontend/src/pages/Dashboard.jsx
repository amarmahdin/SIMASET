import React, { useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import Layout from "./Layout";
import {
  FaUsers,
  FaCar,
  FaPaperPlane,
  FaClipboardList,
  FaFileExcel,
  FaFilePdf,
  FaChevronDown,
} from "react-icons/fa";
import useSocket from "../hooks/useSocket";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  AreaChart,
  Area,
} from "recharts";
import axios from "axios";
import { exportReimburseToExcel } from "../utils/exportToExcel";
import { exportToPdf } from "../utils/exportToPdf";
import { hasPermission } from "../utils/permissions";
import { formatDateTimeIndonesiaFull } from "../utils/dateFormat";
import { API_BASE, apiUrl } from "../utils/apiBase";

const Dashboard = () => {
  const navigate = useNavigate();
  const [userCount, setUserCount] = useState(0);
  const [mobilCount, setMobilCount] = useState(0);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [returnedRequestCount, setReturnedRequestCount] = useState(0);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const permissions = useSelector((state) => state.auth.permissions);
  const role = useSelector((state) => state.auth.role);
  const user = useSelector((state) => state.auth.user);
  const { socket } = useSocket(role, user?.uuid);

  // Redirect Employee to EmployeeDashboard
  useEffect(() => {
    if (role === "Employee") {
      setIsRedirecting(true);
      navigate("/dashboardemployee");
    }
  }, [role, navigate]);

  // Redirect Driver to DashboardPengemudi
  useEffect(() => {
    if (role === "Driver") {
      setIsRedirecting(true);
      navigate("/dashboardpengemudi");
    }
  }, [role, navigate]);

  // Redirect Finance to DashboardFinance
  useEffect(() => {
    if (role === "Finance") {
      setIsRedirecting(true);
      navigate("/dashboardfinance");
    }
  }, [role, navigate]);

  // Redirect Cars Coordinator to their specific dashboard
  useEffect(() => {
    if (role === "Cars Coordinator") {
      navigate("/dashboardkordinator");
    }
  }, [role, navigate]);

  // Role mapping for display
  const getRoleDisplayName = (role) => {
    const roleMap = {
      Superadmin: "Superadmin",
      Administrator: "Admin",
      "Human Resource Development": "HRD",
      Employee: "Employee",
      Driver: "Driver",
      Finance: "Finance",
      "Cars Coordinator": "Cars Coordinator",
    };
    return roleMap[role] || role || "Admin";
  };

  const userData = [
    { month: "Jan", newUsers: 5, activeUsers: 10, inactiveUsers: 2 },
    { month: "Feb", newUsers: 3, activeUsers: 12, inactiveUsers: 1 },
    { month: "Mar", newUsers: 4, activeUsers: 15, inactiveUsers: 3 },
    { month: "Apr", newUsers: 6, activeUsers: 18, inactiveUsers: 2 },
    { month: "Mei", newUsers: 7, activeUsers: 20, inactiveUsers: 4 },
    { month: "Jun", newUsers: 5, activeUsers: 22, inactiveUsers: 3 },
    { month: "Jul", newUsers: 8, activeUsers: 25, inactiveUsers: 5 },
    { month: "Agu", newUsers: 6, activeUsers: 28, inactiveUsers: 4 },
    { month: "Sep", newUsers: 9, activeUsers: 30, inactiveUsers: 6 },
    { month: "Okt", newUsers: 7, activeUsers: 32, inactiveUsers: 5 },
    { month: "Nov", newUsers: 10, activeUsers: 35, inactiveUsers: 7 },
    { month: "Des", newUsers: 8, activeUsers: 50, inactiveUsers: 6 },
  ];

  const [expenseData, setExpenseData] = useState([
    { date: "Jan", expenses: 0 },
    { date: "Feb", expenses: 0 },
    { date: "Mar", expenses: 0 },
    { date: "Apr", expenses: 0 },
    { date: "Mei", expenses: 0 },
    { date: "Jun", expenses: 0 },
    { date: "Jul", expenses: 0 },
    { date: "Agu", expenses: 0 },
    { date: "Sep", expenses: 0 },
    { date: "Okt", expenses: 0 },
    { date: "Nov", expenses: 0 },
    { date: "Des", expenses: 0 },
  ]);
  const [totalExpense, setTotalExpense] = useState(0);
  const [dateRange, setDateRange] = useState("");
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const exportDropdownRef = React.useRef(null);

  const fetchCounts = useCallback(async () => {
    try {
      const [
        userResponse,
        mobilResponse,
        pendingRequestResponse,
        returnedRequestsResponse,
        reimburseYearStatsResponse,
        financeStatsResponse,
      ] = await Promise.all([
        axios.get(apiUrl("/users/count"), {
          withCredentials: true,
        }),
        axios.get(apiUrl("/mobils/count"), {
          withCredentials: true,
        }),
        axios.get(apiUrl("/permintaan/count/pending"), {
          withCredentials: true,
        }),
        axios
          .get(apiUrl("/permintaan"), {
            withCredentials: true,
            params: { status: "returned" },
          })
          .catch(() => ({ data: [] })),
        axios
          .get(apiUrl("/reimburse/year-stats"), {
            withCredentials: true,
          })
          .catch(() => ({ data: { success: false } })),
        axios
          .get(apiUrl("/finance/reimburse-stats"), {
            withCredentials: true,
          })
          .catch(() => ({ data: { success: false } })),
      ]);

      setUserCount(userResponse.data.count);
      setMobilCount(mobilResponse.data.count);
      setPendingRequestCount(pendingRequestResponse.data.count);
      setReturnedRequestCount(
        Array.isArray(returnedRequestsResponse.data)
          ? returnedRequestsResponse.data.length
          : 0
      );

      if (
        reimburseYearStatsResponse.data.success &&
        reimburseYearStatsResponse.data.data
      ) {
        const yearData = reimburseYearStatsResponse.data.data;
        setTotalExpense(yearData.totalAmount || 0);
        setDateRange(yearData.dateRange || "");

        if (yearData.chartData && yearData.chartData.length > 0) {
          const formattedData = yearData.chartData.map((item) => ({
            date: item.month,
            expenses: item.total || 0,
          }));
          setExpenseData(formattedData);
        }
      }

      // Override totalExpense with finance stats totalAmount if available
      if (
        financeStatsResponse.data &&
        (financeStatsResponse.data.data ||
          financeStatsResponse.data.totalAmount !== undefined)
      ) {
        const stats =
          financeStatsResponse.data.data || financeStatsResponse.data;
        if (typeof stats.totalAmount === "number") {
          setTotalExpense(stats.totalAmount);
        }
      }
    } catch (error) {
      console.error("Error fetching counts:", error);
      setUserCount(19);
      setMobilCount(3);
      setPendingRequestCount(8);
      setReturnedRequestCount(0);
    }
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        exportDropdownRef.current &&
        !exportDropdownRef.current.contains(event.target)
      ) {
        setIsExportDropdownOpen(false);
      }
    };
    if (isExportDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isExportDropdownOpen]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  // Real-time count updates via WebSocket
  useEffect(() => {
    if (socket) {
      const handleNewRequest = () => {
        setPendingRequestCount((prev) => prev + 1);
        fetchCounts();
      };

      const handleRequestUpdated = () => {
        fetchCounts();
      };

      const handleRequestDeleted = () => {
        fetchCounts();
      };

      const handleDriverStatusUpdate = (data) => {
        console.log("Received driver status update in Dashboard:", data);
        // You can add logic here to update driver-related statistics if needed
        // For example, update available drivers count, etc.
      };

      const handleRequestRejected = (data) => {
        console.log("Received request-rejected event:", data);
        // Update counts when request is rejected
        setPendingRequestCount((prev) => Math.max(0, prev - 1));
        fetchCounts();
      };

      const handleReturnRequest = (data) => {
        console.log("Received return-request event:", data);
        // Update counts when return request is made
        fetchCounts();
      };

      const handleReturnApproved = (data) => {
        console.log("Received return-approved event:", data);
        // Update counts when return is approved
        fetchCounts();
      };

      // Add WebSocket listeners for real-time updates
      socket.on("new-request", handleNewRequest);
      socket.on("request-updated", handleRequestUpdated);
      socket.on("request-deleted", handleRequestDeleted);
      socket.on("driver-status-updated", handleDriverStatusUpdate);
      socket.on("request-rejected", handleRequestRejected);
      socket.on("return-request", handleReturnRequest);
      socket.on("return-approved", handleReturnApproved);

      return () => {
        socket.off("new-request", handleNewRequest);
        socket.off("request-updated", handleRequestUpdated);
        socket.off("request-deleted", handleRequestDeleted);
        socket.off("driver-status-updated", handleDriverStatusUpdate);
        socket.off("request-rejected", handleRequestRejected);
        socket.off("return-request", handleReturnRequest);
        socket.off("return-approved", handleReturnApproved);
      };
    }
  }, [socket, fetchCounts]);

  // Use utility function for permission checking

  // Show loading state while redirecting Employee or Driver
  if (isRedirecting || role === "Employee" || role === "Driver") {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9] mb-4"></div>
            <p className="text-gray-600">
              {role === "Employee"
                ? "Mengalihkan ke Dashboard Employee..."
                : role === "Driver"
                ? "Mengalihkan ke Dashboard Pengemudi..."
                : "Mengalihkan..."}
            </p>
          </div>
        </div>
      </Layout>
    );
  }

  if (role === "Cars Coordinator") {
    return null; // Component will redirect, so return null during redirect
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className="flex">
          <div className="ml-4 mt-5 w-1.5 h-7 bg-[#1F5AAD]"></div>
          <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
            Dashboard
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          Dashboard {getRoleDisplayName(role)}
        </h1>
        <div className="flex flex-wrap p-4 gap-4 text-white text-sm justify-center">
          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#0686D4] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Total Pengguna</p>
                {hasPermission(permissions, "view count users", role) && (
                  <h1 className="font-bold text-2xl">{userCount}</h1>
                )}
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaUsers className="w-5 h-5 text-[#0686D4]" />
              </div>
            </div>
          </div>
          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#5197F9] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Total Mobil</p>
                {hasPermission(permissions, "view count cars", role) && (
                  <h1 className="font-bold text-2xl">{mobilCount}</h1>
                )}
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaCar className="w-5 h-5 text-[#5197F9]" />
              </div>
            </div>
          </div>
          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#8C62FF] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Request</p>
                {hasPermission(
                  permissions,
                  "view count pending request",
                  role
                ) && (
                  <h1 className="font-bold text-2xl">{pendingRequestCount}</h1>
                )}
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaPaperPlane className="w-5 h-5 text-[#8C62FF]" />
              </div>
            </div>
          </div>
          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#0EA976] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Total Request</p>
                {hasPermission(
                  permissions,
                  "view count total request",
                  role
                ) && (
                  <h1 className="font-bold text-2xl">{returnedRequestCount}</h1>
                )}
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaClipboardList className="w-5 h-5 text-[#0EA976]" />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-8 mt-4 mb-8 justify-center">
          <div className="flex-1 max-w-full lg:max-w-[720px] rounded-[20px] border-[1px] border-[#E5E7E9] shadow-lg shadow-[#E5E7E9]">
            <h2 className="text-xl font-semibold text-[#333333] mb-2 ml-3 mt-2 flex">
              User Statistics <p className="text-xs mt-2 ml-2">(Per Tahun)</p>
            </h2>
            <div className="border-[1px] w-full mb-4 border-[#E5E7E9]"></div>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={userData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Legend />
                <Bar
                  dataKey="newUsers"
                  fill="#1E90FF"
                  name="Active Users"
                />{" "}
                {/* Blue */}
                <Bar
                  dataKey="activeUsers"
                  fill="#FF8C00"
                  name="New Visitors"
                />{" "}
                {/* Orange */}
                <Bar
                  dataKey="inactiveUsers"
                  fill="#FF0000"
                  name="Subscribers"
                />{" "}
                {/* Red */}
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex-1 max-w-full lg:max-w-[400px] h-[250px] bg-blue-100 rounded-[20px] border-[1px] border-[#E5E7E9] shadow-lg shadow-[#E5E7E9] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center p-2 flex-shrink-0">
              <h2 className="ml-2 text-xl font-bold text-[#333333]">
                Pengeluaran Tahun Ini
              </h2>
              <div className="relative" ref={exportDropdownRef}>
                <button
                  onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
                  className="bg-blue-500 mr-2 mt-2 text-white px-4 py-2 rounded text-sm cursor-pointer flex items-center space-x-2"
                >
                  <FaFileExcel />
                  <span>Export</span>
                  <FaChevronDown className="text-xs" />
                </button>
                {isExportDropdownOpen && (
                  <div className="absolute right-0 mt-1 bg-white border border-gray-200 rounded shadow-md z-10 w-44">
                    <button
                      onClick={async () => {
                        try {
                          let reimburses = [];
                          const financeScopeRoles = [
                            "Finance",
                            "Administrator",
                            "Superadmin",
                            "Human Resource Development",
                            "Cars Coordinator",
                          ];
                          if (financeScopeRoles.includes(role)) {
                            const [approvedResp, recentResp] = await Promise.all([
                              fetch(
                                apiUrl("/finance/reimburses?history=true"),
                                { credentials: "include" }
                              ),
                              fetch(
                                apiUrl("/finance/reimburses?history=false"),
                                { credentials: "include" }
                              ),
                            ]);
                            if (approvedResp.ok) {
                              const approvedPayload = await approvedResp.json();
                              const approved =
                                approvedPayload.reimburses ||
                                approvedPayload.data?.reimburses ||
                                [];
                              reimburses = reimburses.concat(approved);
                            }
                            if (recentResp.ok) {
                              const recentPayload = await recentResp.json();
                              const recent =
                                recentPayload.reimburses ||
                                recentPayload.data?.reimburses ||
                                [];
                              reimburses = reimburses.concat(recent);
                            }
                            const seen = new Set();
                            reimburses = reimburses.filter((r) => {
                              const key =
                                r.uuid ||
                                r.id ||
                                r.trip_uuid ||
                                `${r.description}-${r.date}`;
                              if (seen.has(key)) return false;
                              seen.add(key);
                              return true;
                            });
                          } else if (role === "Driver") {
                            const resp = await fetch(
                              apiUrl("/driver/reimburses"),
                              { credentials: "include" }
                            );
                            if (!resp.ok)
                              throw new Error(
                                "Gagal mengambil data riwayat reimburse"
                              );
                            const payload = await resp.json();
                            reimburses =
                              payload.reimburses || payload.data?.reimburses || [];
                          } else {
                            const resp = await fetch(
                              apiUrl("/employee/reimburses"),
                              { credentials: "include" }
                            );
                            if (!resp.ok)
                              throw new Error(
                                "Gagal mengambil data riwayat reimburse"
                              );
                            const payload = await resp.json();
                            reimburses =
                              payload.reimburses || payload.data?.reimburses || [];
                          }

                          if (!Array.isArray(reimburses) || reimburses.length === 0) {
                            alert("Tidak ada data reimburse yang dapat diekspor.");
                            return;
                          }

                          try {
                            const tripIds = Array.from(
                              new Set(
                                reimburses
                                  .map(
                                    (r) => r.trip_id || r.trip_uuid || r.trip?.uuid
                                  )
                                  .filter(Boolean)
                              )
                            );
                            const tripMap = {};
                            await Promise.all(
                              tripIds.map(async (id) => {
                                try {
                                  let res = await fetch(
                                    apiUrl(`/permintaan/${id}`),
                                    { credentials: "include" }
                                  );
                                  if (!res.ok) {
                                    res = await fetch(
                                      apiUrl(`/pengajuan/${id}`),
                                      { credentials: "include" }
                                    );
                                  }
                                  if (res.ok) {
                                    const tripData = await res.json();
                                    tripMap[id] = tripData;
                                  }
                                } catch {
                                  // ignore
                                }
                              })
                            );
                            reimburses = reimburses.map((r) => {
                              const id = r.trip_id || r.trip_uuid || r.trip?.uuid;
                              const trip = id ? tripMap[id] : null;
                              if (trip) {
                                return {
                                  ...r,
                                  employee_name:
                                    r.employee_name ||
                                    r.borrower_name ||
                                    r.user_name ||
                                    trip.user?.name ||
                                    "-",
                                  car_plate:
                                    r.car_plate ||
                                    r.no_polisi ||
                                    trip.mobil?.no_polisi ||
                                    "-",
                                };
                              }
                              return r;
                            });
                          } catch {
                            // ignore
                          }

                          const filename = `pengeluaran-tahun-ini-${new Date()
                            .toISOString()
                            .slice(0, 10)}.xlsx`;
                          exportReimburseToExcel({
                            data: reimburses,
                            filename,
                            worksheetName: "Pengeluaran Tahun Ini",
                          });
                        } catch (err) {
                          alert(err.message || "Gagal mengekspor Excel");
                        } finally {
                          setIsExportDropdownOpen(false);
                        }
                      }}
                      className="w-full flex items-center px-3 py-2 text-sm hover:bg-gray-100"
                    >
                      <FaFileExcel className="mr-2 text-green-700" />
                      Excel
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          let reimburses = [];
                          const financeScopeRoles = [
                            "Finance",
                            "Administrator",
                            "Superadmin",
                            "Human Resource Development",
                            "Cars Coordinator",
                          ];
                          if (financeScopeRoles.includes(role)) {
                            const [approvedResp, recentResp] = await Promise.all([
                              fetch(
                                apiUrl("/finance/reimburses?history=true"),
                                { credentials: "include" }
                              ),
                              fetch(
                                apiUrl("/finance/reimburses?history=false"),
                                { credentials: "include" }
                              ),
                            ]);
                            if (approvedResp.ok) {
                              const approvedPayload = await approvedResp.json();
                              const approved =
                                approvedPayload.reimburses ||
                                approvedPayload.data?.reimburses ||
                                [];
                              reimburses = reimburses.concat(approved);
                            }
                            if (recentResp.ok) {
                              const recentPayload = await recentResp.json();
                              const recent =
                                recentPayload.reimburses ||
                                recentPayload.data?.reimburses ||
                                [];
                              reimburses = reimburses.concat(recent);
                            }
                            const seen = new Set();
                            reimburses = reimburses.filter((r) => {
                              const key =
                                r.uuid ||
                                r.id ||
                                r.trip_uuid ||
                                `${r.description}-${r.date}`;
                              if (seen.has(key)) return false;
                              seen.add(key);
                              return true;
                            });
                          } else if (role === "Driver") {
                            const resp = await fetch(
                              apiUrl("/driver/reimburses"),
                              { credentials: "include" }
                            );
                            if (!resp.ok)
                              throw new Error(
                                "Gagal mengambil data riwayat reimburse"
                              );
                            const payload = await resp.json();
                            reimburses =
                              payload.reimburses || payload.data?.reimburses || [];
                          } else {
                            const resp = await fetch(
                              apiUrl("/employee/reimburses"),
                              { credentials: "include" }
                            );
                            if (!resp.ok)
                              throw new Error(
                                "Gagal mengambil data riwayat reimburse"
                              );
                            const payload = await resp.json();
                            reimburses =
                              payload.reimburses || payload.data?.reimburses || [];
                          }

                          if (!Array.isArray(reimburses) || reimburses.length === 0) {
                            alert("Tidak ada data reimburse yang dapat diekspor.");
                            return;
                          }

                          // Format currency helper
                          const formatCurrency = (value) => {
                            if (value === null || value === undefined || value === '') return '-';
                            const number = Number(value);
                            if (Number.isNaN(number)) return value;
                            const rounded = Math.round(number);
                            const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
                            return `RP. ${formatted}`;
                          };

                          // Get source type label
                          const getSourceTypeLabel = (sourceType) => {
                            const type = (sourceType || "personal").toLowerCase();
                            if (type === "company_wallet") return "Kas Perusahaan";
                            if (type === "advance") return "Dana Advance";
                            return "Uang Pribadi";
                          };

                          const rows = reimburses.map((r, idx) => {
                            const driverName = r.driver_name || (r.trip && r.trip.driver?.name) || (r.driver && r.driver.name) || '-';
                            const submitterName = r.submitter_name || driverName;
                            const submitterRole = r.submitter_role || '-';
                            const submitterDisplay = submitterName !== '-' && submitterRole !== '-' 
                              ? `${submitterName} (${submitterRole})`
                              : submitterName;
                            
                            const employeeName = r.employee_name ||
                              r.borrower_name ||
                              r.user_name ||
                              (r.user && r.user.name) ||
                              '-';
                            
                            const mobilDisplay = r.trip?.mobil
                              ? `${r.trip.mobil.tipe || r.trip.mobil.nama || '-'} - ${r.trip.mobil.no_polisi || '-'}`
                              : (r.mobil 
                                ? `${r.mobil.tipe || r.mobil.nama || '-'} - ${r.mobil.no_polisi || '-'}`
                                : (r.car_plate || r.no_polisi || '-'));
                            
                            const tujuan = r.trip?.destination || r.destination || r.trip?.purpose || r.purpose || '-';
                            const tanggalPerjalanan = r.trip?.borrowed_at_plan || r.borrowed_at_plan || r.trip?.borrowed_at || '';
                            const tanggalPengeluaran = r.date || r.created_at || r.updated_at || '';
                            const lokasiPengeluaran = r.fuel_station || r.expense_location || '-';
                            
                            const amount = parseFloat(r.amount || 0);
                            const approvedAmount = parseFloat(r.approved_amount || 0);
                            const selisih = r.status === 'approved' && approvedAmount > 0 && approvedAmount !== amount
                              ? amount - approvedAmount
                              : null;
                            
                            const isPersonalSource = (r.source_type || "personal").toLowerCase() === "personal";
                            
                            return {
                              __no: idx + 1,
                              'Pengemudi': driverName,
                              'Yang Mengajukan': submitterDisplay,
                              'Employee (Peminjam)': employeeName,
                              'Mobil': mobilDisplay,
                              'Tujuan': tujuan,
                              'Tanggal Perjalanan': tanggalPerjalanan ? formatDateTimeIndonesiaFull(tanggalPerjalanan) : '-',
                              'Tanggal Pengeluaran': tanggalPengeluaran ? formatDateTimeIndonesiaFull(tanggalPengeluaran) : '-',
                              'Lokasi Pengeluaran': lokasiPengeluaran,
                              'Deskripsi': r.description || '-',
                              'Jumlah Diajukan': formatCurrency(r.amount),
                              'Jumlah yang Disetujui': r.status === 'approved' && approvedAmount > 0 ? formatCurrency(approvedAmount) : '-',
                              'Selisih': selisih !== null ? formatCurrency(selisih) : '-',
                              'Alasan Pemotongan': r.partial_approval_reason || '-',
                              'Sumber Dana': getSourceTypeLabel(r.source_type),
                              'Nomor Rekening': isPersonalSource ? (r.account_number || '-') : '-',
                              'Nama Bank': isPersonalSource ? (r.bank_name || '-') : '-',
                              'Nama Pemilik Rekening': isPersonalSource ? (r.account_owner_name || '-') : '-',
                              'Status': (r.status || '-').toUpperCase(),
                              'Alasan Penolakan': r.rejection_reason || '-',
                              'Tanggal Upload Bukti Transfer': r.transfer_proof_uploaded_at ? formatDateTimeIndonesiaFull(r.transfer_proof_uploaded_at) : '-',
                            };
                          });

                          const columns = [
                            { label: "No", key: "__no" },
                            { label: "Pengemudi", key: "Pengemudi" },
                            { label: "Yang Mengajukan", key: "Yang Mengajukan" },
                            { label: "Employee (Peminjam)", key: "Employee (Peminjam)" },
                            { label: "Mobil", key: "Mobil" },
                            { label: "Tujuan", key: "Tujuan" },
                            { label: "Tanggal Perjalanan", key: "Tanggal Perjalanan" },
                            { label: "Tanggal Pengeluaran", key: "Tanggal Pengeluaran" },
                            { label: "Lokasi Pengeluaran", key: "Lokasi Pengeluaran" },
                            { label: "Deskripsi", key: "Deskripsi" },
                            { label: "Jumlah Diajukan", key: "Jumlah Diajukan" },
                            { label: "Jumlah yang Disetujui", key: "Jumlah yang Disetujui" },
                            { label: "Selisih", key: "Selisih" },
                            { label: "Alasan Pemotongan", key: "Alasan Pemotongan" },
                            { label: "Sumber Dana", key: "Sumber Dana" },
                            { label: "Nomor Rekening", key: "Nomor Rekening" },
                            { label: "Nama Bank", key: "Nama Bank" },
                            { label: "Nama Pemilik Rekening", key: "Nama Pemilik Rekening" },
                            { label: "Status", key: "Status" },
                            { label: "Alasan Penolakan", key: "Alasan Penolakan" },
                            { label: "Tanggal Upload Bukti Transfer", key: "Tanggal Upload Bukti Transfer" },
                          ];

                          await exportToPdf({
                            title: "Pengeluaran Tahun Ini",
                            columns,
                            data: rows,
                            filename: `pengeluaran-tahun-ini-${new Date()
                              .toISOString()
                              .slice(0, 10)}.pdf`,
                          });
                        } catch (err) {
                          alert(err.message || "Gagal mengekspor PDF");
                        } finally {
                          setIsExportDropdownOpen(false);
                        }
                      }}
                      className="w-full flex items-center px-3 py-2 text-sm hover:bg-gray-100"
                    >
                      <FaFilePdf className="mr-2 text-red-600" />
                      PDF
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-between items-center text-sm text-gray-600 p-2 flex-shrink-0">
              <span className="ml-4">{dateRange || "Loading..."}</span>
              <span className="font-bold text-blue-600 text-xl mr-4">
                Rp{totalExpense.toLocaleString("id-ID")}
              </span>
            </div>
            <div className="flex-1 ml-3 mb-4 overflow-hidden">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={expenseData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7E9" />
                  <XAxis dataKey="date" hide />
                  <YAxis hide />
                  <Tooltip
                    formatter={(value) => [
                      `Rp${value.toLocaleString()}`,
                      "Expenses",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    stroke="#1E90FF"
                    strokeWidth={2}
                    fill="#1E90FF"
                    fillOpacity={0.3}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Dashboard;
