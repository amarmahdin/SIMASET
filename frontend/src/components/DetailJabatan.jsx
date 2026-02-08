import React, { useState, useEffect, useMemo, useRef } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  FaUserShield,
  FaArrowLeft,
  FaSearch,
  FaChevronLeft,
  FaChevronRight,
} from "react-icons/fa";
import Layout from "../pages/Layout";
import { getSimplifiedDriverStatus } from "../utils/driverStatus";

const DetailJabatan = ({ roleId: propRoleId, onClose }) => {
  const { id: paramId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { role } = useSelector((state) => state.auth);
  const roleId = propRoleId || paramId;
  const [formData, setFormData] = useState({
    name: "",
    atasan: "",
  });

  // Individual permissions with toggle switches (read-only)
  const [permissions, setPermissions] = useState({
    // Dashboard Management
    viewCountUsers: false,
    viewCountTotalRequest: false,
    viewCountCars: false,
    viewCountPendingRequest: false,

    // User Management
    usersMenu: false,
    editUser: false,
    viewUsers: false,
    showUser: false,
    createUser: false,
    deleteUser: false,

    // Roles Management
    rolesMenu: false,
    editRole: false,
    viewRoles: false,
    showRole: false,
    createRole: false,
    deleteRole: false,

    // Cars Management
    carsMenu: false,
    editCar: false,
    viewCars: false,
    showCar: false,
    createCar: false,
    deleteCar: false,

    // Car Request Management (Admin/Coordinator)
    requestsMenu: false,
    editRequest: false,
    viewRequest: false,
    detailRequest: false,
    createRequest: false,
    deleteRequest: false,

    // My Car Request Management (Employee/User)
    myRequestMenu: false,
    myCreateRequest: false,
    myDeleteRequest: false,
    myViewRequest: false,
    myEditRequest: false,
    myRequestHistory: false,
    myDetailRequest: false,
    viewPengajuan: false,

    // Car Coordinators Management
    carCoordinatorsMenu: false,
    viewDrivers: false,

    // Drivers Management
    driversMenu: false,
    viewDriversDashboard: false,
  });

  // Direct mapping from permission keys to backend permission names
  const permissionKeyToName = useMemo(
    () => ({
      // Dashboard Management
      viewCountUsers: "view count users",
      viewCountTotalRequest: "view count total request",
      viewCountCars: "view count cars",
      viewCountPendingRequest: "view count pending request",

      // User Management
      usersMenu: "users menu",
      editUser: "edit user",
      viewUsers: "view users",
      showUser: "show user",
      createUser: "create user",
      deleteUser: "delete user",

      // Roles Management
      rolesMenu: "roles menu",
      editRole: "edit role",
      viewRoles: "view roles",
      showRole: "show role",
      createRole: "create role",
      deleteRole: "delete role",

      // Cars Management
      carsMenu: "cars menu",
      editCar: "edit car",
      viewCars: "view cars",
      showCar: "show car",
      createCar: "create car",
      deleteCar: "delete car",

      // Requests Management
      requestsMenu: "requests menu",
      editRequest: "edit request",
      viewRequest: "view request",
      detailRequest: "detail request",
      createRequest: "create request",
      deleteRequest: "delete request",

      // My Car Request Management
      myRequestMenu: "my request menu",
      myCreateRequest: "my create request",
      myDeleteRequest: "my delete request",
      myViewRequest: "my view request",
      myEditRequest: "my edit request",
      myRequestHistory: "my request history",
      myDetailRequest: "my detail request",
      viewPengajuan: "view pengajuan",

      // Car Coordinators Management
      carCoordinatorsMenu: "car coordinators menu",
      viewDrivers: "view drivers",

      // Drivers Management
      driversMenu: "drivers menu",
      viewDriversDashboard: "view drivers dashboard",
    }),
    []
  );

  // Permission categories for UI grouping
  const permissionCategories = {
    "Dashboard Management": [
      "viewCountUsers",
      "viewCountTotalRequest",
      "viewCountCars",
      "viewCountPendingRequest",
    ],
    "User Management": [
      "usersMenu",
      "editUser",
      "viewUsers",
      "showUser",
      "createUser",
      "deleteUser",
    ],
    "Roles Management": [
      "rolesMenu",
      "editRole",
      "viewRoles",
      "showRole",
      "createRole",
      "deleteRole",
    ],
    "Cars Management": [
      "carsMenu",
      "editCar",
      "viewCars",
      "showCar",
      "createCar",
      "deleteCar",
    ],
    "Requests Management": [
      "requestsMenu",
      "editRequest",
      "viewRequest",
      "detailRequest",
      "createRequest",
      "deleteRequest",
    ],
    "My Car Request Management": [
      "myRequestMenu",
      "myCreateRequest",
      "myDeleteRequest",
      "myViewRequest",
      "myEditRequest",
      "myRequestHistory",
      "myDetailRequest",
      "viewPengajuan",
    ],
    "Car Coordinators Management": ["carCoordinatorsMenu", "viewDrivers"],
    "Drivers Management": ["driversMenu", "viewDriversDashboard"],
  };

  const [loading, setLoading] = useState(true);
  const [allUsers, setAllUsers] = useState([]); // Store all users untuk filtering
  const [usersLoading, setUsersLoading] = useState(false);

  // Search dan pagination state
  const [searchQuery, setSearchQuery] = useState("");
  const handleBack = () => {
    if (onClose) {
      onClose();
      return;
    }

    const fromPath = location.state?.from;
    if (fromPath) {
      navigate(fromPath, { replace: true });
      return;
    }

    navigate("/jabatan");
  };

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownDirection, setDropdownDirection] = useState("below");
  const dropdownRef = useRef(null);

  useEffect(() => {
    const fetchRoleAndPermissions = async () => {
      try {
        // Fetch role details
        const roleResponse = await fetch(
          apiUrl(`/roles/${roleId}`),
          {
            credentials: "include",
          }
        );
        if (!roleResponse.ok) throw new Error("Gagal memuat data jabatan");
        const roleData = await roleResponse.json();
        setFormData({
          name: roleData.name,
          atasan: roleData.parent_id || "", // Use parent_id instead of atasan
        });

        // Fetch current permissions for this role using correct API
        const rolePermResponse = await fetch(
          apiUrl(`/roles/${roleId}/permissions`),
          {
            credentials: "include",
          }
        );
        if (rolePermResponse.ok) {
          const rolePermData = await rolePermResponse.json();

          // rolePermData is an array of permission names
          const permNames = Array.isArray(rolePermData) ? rolePermData : [];

          // Update individual permissions
          const updatedPermissions = {};
          Object.keys(permissionKeyToName).forEach((permKey) => {
            const permName = permissionKeyToName[permKey];
            const isEnabled = permNames.includes(permName);
            updatedPermissions[permKey] = isEnabled;
          });

          setPermissions(updatedPermissions);
        } else {
          console.error(
            "Failed to fetch role permissions:",
            rolePermResponse.status,
            rolePermResponse.statusText
          );
        }

        // Fetch users dengan jabatan ini
        setUsersLoading(true);
        try {
          const usersResponse = await fetch(apiUrl(`/users`), {
            credentials: "include",
          });
          if (usersResponse.ok) {
            const usersData = await usersResponse.json();
            // Filter users berdasarkan role name yang sesuai dengan jabatan
            const filteredUsers = usersData.filter(
              (user) => user.role && user.role.name === roleData.name
            );
            setAllUsers(filteredUsers);
          }
        } catch (error) {
          console.error("Error fetching users:", error);
        } finally {
          setUsersLoading(false);
        }
      } catch (error) {
        alert(error.message);
      } finally {
        setLoading(false);
      }
    };

    fetchRoleAndPermissions();
  }, [roleId, permissionKeyToName]);

  // Filter dan pagination logic
  const filteredUsers = useMemo(() => {
    return allUsers.filter(
      (user) =>
        user.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.nip?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.email?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [allUsers, searchQuery]);

  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);

  const paginatedUsers = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredUsers.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredUsers, currentPage, itemsPerPage]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };

    if (isDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDropdownOpen]);

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  const handlePrevPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  const handleToggleDropdown = () => {
    if (!isDropdownOpen) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const estimatedDropdownHeight = 200;

      if (spaceBelow < estimatedDropdownHeight) {
        setDropdownDirection("above");
      } else {
        setDropdownDirection("below");
      }
    }
    setIsDropdownOpen(!isDropdownOpen);
  };

  const handleItemsPerPageChange = (value) => {
    setItemsPerPage(Number(value));
    setCurrentPage(1);
    setIsDropdownOpen(false);
  };

  // Helper function to get user-friendly permission labels
  const getPermissionLabel = (permKey) => {
    const labels = {
      // Dashboard Management
      viewCountUsers: "View Count Users",
      viewCountTotalRequest: "View Count Total Request",
      viewCountCars: "View Count Cars",
      viewCountPendingRequest: "View Count Pending Request",

      // User Management
      usersMenu: "Users Menu",
      editUser: "Edit User",
      viewUsers: "View Users",
      showUser: "Show User Details",
      createUser: "Create User",
      deleteUser: "Delete User",

      // Roles Management
      rolesMenu: "Roles Menu",
      editRole: "Edit Role",
      viewRoles: "View Roles",
      showRole: "Show Role Details",
      createRole: "Create Role",
      deleteRole: "Delete Role",

      // Cars Management
      carsMenu: "Cars Menu",
      editCar: "Edit Car",
      viewCars: "View Cars",
      showCar: "Show Car Details",
      createCar: "Create Car",
      deleteCar: "Delete Car",

      // Car Request Management
      requestsMenu: "Requests Menu",
      editRequest: "Edit Request",
      viewRequest: "View Request",
      detailRequest: "View Request Details",
      createRequest: "Create Request",
      deleteRequest: "Delete Request",

      // My Car Request Management
      myRequestMenu: "My Request Menu",
      myCreateRequest: "Create My Request",
      myDeleteRequest: "Delete My Request",
      myViewRequest: "View My Request",
      myEditRequest: "Edit My Request",
      myRequestHistory: "My Request History",
      myDetailRequest: "View My Request Details",
      viewPengajuan: "View Pengajuan",

      // Car Coordinators Management
      carCoordinatorsMenu: "Car Coordinators Menu",
      viewDrivers: "View Drivers",

      // Drivers Management
      driversMenu: "Drivers Menu",
      viewDriversDashboard: "View Drivers Dashboard",
    };

    return (
      labels[permKey] ||
      permKey
        .replace(/([A-Z])/g, " $1")
        .replace(/^./, (str) => str.toUpperCase())
    );
  };

  // Always render - use conditional rendering in JSX instead of early return
  // This ensures hooks are always called with the same number every render
  return (
    <Layout>
      {loading ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data jabatan...</p>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-[8px] min-h-screen">
          {/* Header with Action Buttons */}
          <div className="flex justify-between items-center p-4 border-b border-[#E5E7E9] border-w-[10px]">
            <div className="">
              <div className="flex">
                <div className="w-[6px] h-[28px] bg-[#1F5AAD]"></div>
                <h1 className="font-bold text-xl text-[#333333] ml-2">
                  Detail Jabatan
                </h1>
              </div>
              <h1 className="text-[#9C9C9C] mt-1">Detail Data Jabatan</h1>
            </div>
            <div className="flex space-x-3">
              <button
                onClick={handleBack}
                className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold py-2 px-2 text-xs rounded focus:outline-none focus:shadow-outline cursor-pointer"
              >
                <FaArrowLeft className="mr-2" />
                Kembali
              </button>
            </div>
          </div>

          <div className="">
            <div className="p-4 space-y-4">
              {/* Left section: Nama Jabatan, Atasan */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2">
                  <label
                    htmlFor="name"
                    className="text-[#6B7FBD] text-sm font-bold mb-1 flex sm:w-32"
                  >
                    Nama Jabatan
                  </label>
                  <div className="ml-0 sm:ml-4 text-gray-800 font-medium break-words">
                    {formData.name}
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2">
                  <label
                    htmlFor="atasan"
                    className="text-[#6B7FBD] text-sm font-bold mb-1 flex sm:w-32"
                  >
                    Atasan
                  </label>
                  <div className="text-gray-800 font-medium ml-0 sm:ml-4 break-words">
                    {formData.atasan || "-"}
                  </div>
                </div>
              </div>

              {/* Section: Users dengan Jabatan ini */}
              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-gray-700 text-lg font-bold mb-4">
                    Pengguna Jabatan
                  </label>

                  {/* Search Bar */}
                  {!usersLoading && allUsers.length > 0 && (
                    <div className="mb-4">
                      <div className="relative">
                        <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                        <input
                          type="text"
                          placeholder="Cari pengguna..."
                          value={searchQuery}
                          onChange={handleSearchChange}
                          className="w-full sm:w-[200px] max-w-md pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
                        />
                      </div>
                    </div>
                  )}

                  {usersLoading ? (
                    <div className="text-center py-4">
                      <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-[#2671D9]"></div>
                      <p className="mt-2 text-gray-600 text-sm">
                        Memuat data pengguna...
                      </p>
                    </div>
                  ) : filteredUsers.length > 0 ? (
                    <>
                      <div className="border-[1px] border-gray-300 rounded-lg overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[600px]">
                            <thead className="bg-gray-50">
                              <tr>
                                <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  No
                                </th>
                                <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  NIP
                                </th>
                                <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Nama
                                </th>
                                <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Email
                                </th>
                                <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Status
                                </th>
                                <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Aksi
                                </th>
                              </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                              {paginatedUsers.map((user, index) => (
                                <tr
                                  key={user.uuid}
                                  className="hover:bg-gray-50"
                                >
                                  <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                                    {(currentPage - 1) * itemsPerPage +
                                      index +
                                      1}
                                  </td>
                                  <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                                    {user.nip || "-"}
                                  </td>
                                  <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                                    {user.name || "-"}
                                  </td>
                                  <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                                    {user.email || "-"}
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap text-sm">
                                    {(() => {
                                      const statusInfo =
                                        getSimplifiedDriverStatus(user.status);
                                      return (
                                        <span
                                          className={`px-2 py-1 rounded-full text-xs font-semibold ${statusInfo.style}`}
                                        >
                                          {statusInfo.text}
                                        </span>
                                      );
                                    })()}
                                  </td>
                                  <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                                    {(role === "Superadmin" ||
                                      role === "Administrator") && (
                                      <button
                                        onClick={() =>
                                          navigate(
                                            `/jabatan/user-permissions/${roleId}/${user.uuid}`
                                          )
                                        }
                                        className="text-purple-600 hover:text-purple-900 p-1 cursor-pointer"
                                        title="Manage Permissions User"
                                      >
                                        <FaUserShield />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Pagination */}
                      {filteredUsers.length > 0 && (
                        <div className="flex items-center justify-between gap-3 mt-4 px-4 py-3 bg-white border-t border-gray-200">
                          <div className="flex items-center space-x-2">
                            <div className="text-sm text-gray-700">
                              Menampilkan
                            </div>
                            <div
                              className="relative inline-block"
                              ref={dropdownRef}
                            >
                              <button
                                type="button"
                                onClick={handleToggleDropdown}
                                className="cursor-pointer px-2 py-1 border border-[#E5E7E9] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2671D9] bg-white flex items-center justify-between min-w-[10px]"
                              >
                                {itemsPerPage}
                                <svg
                                  className={`w-3 h-4 ml-1 transition-transform duration-200 ${
                                    isDropdownOpen ? "rotate-180" : ""
                                  }`}
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 9l-7 7-7-7"
                                  />
                                </svg>
                              </button>
                              {isDropdownOpen && (
                                <div
                                  className={`absolute left-0 bg-white border border-[#E5E7E9] rounded-b-lg shadow-lg z-10 min-w-[45px] ${
                                    dropdownDirection === "below"
                                      ? "top-full mt-1"
                                      : "bottom-full mb-1"
                                  }`}
                                >
                                  {[5, 7, 10].map((option) => (
                                    <button
                                      key={option}
                                      type="button"
                                      onClick={() =>
                                        handleItemsPerPageChange(option)
                                      }
                                      className={`w-full px-3 py-2 text-sm text-gray-700 hover:bg-[#2671D9] hover:text-white border-b border-[#E5E7E9] last:border-b-0 ${
                                        option === itemsPerPage
                                          ? "bg-[#2671D9] text-white"
                                          : ""
                                      }`}
                                    >
                                      {option}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="text-sm text-gray-700 flex">
                              dari{" "}
                              <div className="font-bold mr-1 ml-1">
                                {filteredUsers.length}
                              </div>{" "}
                              Data
                            </div>
                          </div>
                          <div className="max-w-full overflow-x-auto flex-shrink-0">
                            <nav className="relative z-0 inline-flex rounded-md space-x-1 text-[14px]">
                              <button
                                onClick={handlePrevPage}
                                disabled={currentPage === 1}
                                className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <span className="sr-only">Previous</span>
                                <FaChevronLeft className="h-4 w-4" />
                              </button>
                              {totalPages <= 5 ? (
                                Array.from({ length: totalPages }, (_, i) => (
                                  <button
                                    key={i + 1}
                                    onClick={() => handlePageChange(i + 1)}
                                    className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                      currentPage === i + 1
                                        ? "z-10 rounded-md bg-[#2671D9] text-white"
                                        : "text-gray-500 hover:bg-gray-50"
                                    }`}
                                  >
                                    {i + 1}
                                  </button>
                                ))
                              ) : (
                                <>
                                  {currentPage <= 3 ? (
                                    <>
                                      {Array.from({ length: 5 }, (_, i) => (
                                        <button
                                          key={i + 1}
                                          onClick={() =>
                                            handlePageChange(i + 1)
                                          }
                                          className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                            currentPage === i + 1
                                              ? "z-10 bg-[#2671D9] text-white"
                                              : "text-gray-500 hover:bg-gray-50"
                                          }`}
                                        >
                                          {i + 1}
                                        </button>
                                      ))}
                                      <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                                        ...
                                      </span>
                                      <button
                                        onClick={() =>
                                          handlePageChange(totalPages)
                                        }
                                        className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                                      >
                                        {totalPages}
                                      </button>
                                    </>
                                  ) : currentPage >= totalPages - 2 ? (
                                    <>
                                      <button
                                        onClick={() => handlePageChange(1)}
                                        className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-l-md cursor-pointer"
                                      >
                                        1
                                      </button>
                                      <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                                        ...
                                      </span>
                                      {Array.from({ length: 5 }, (_, i) => {
                                        const page = totalPages - 4 + i;
                                        return (
                                          <button
                                            key={page}
                                            onClick={() =>
                                              handlePageChange(page)
                                            }
                                            className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                              currentPage === page
                                                ? "z-10 bg-[#2671D9] text-white"
                                                : "text-gray-500 hover:bg-gray-50"
                                            }`}
                                          >
                                            {page}
                                          </button>
                                        );
                                      })}
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        onClick={() => handlePageChange(1)}
                                        className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-l-md cursor-pointer"
                                      >
                                        1
                                      </button>
                                      <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                                        ...
                                      </span>
                                      {Array.from({ length: 3 }, (_, i) => {
                                        const page = currentPage - 1 + i;
                                        return (
                                          <button
                                            key={page}
                                            onClick={() =>
                                              handlePageChange(page)
                                            }
                                            className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                              currentPage === page
                                                ? "z-10 bg-[#2671D9] text-white"
                                                : "text-gray-500 hover:bg-gray-50"
                                            }`}
                                          >
                                            {page}
                                          </button>
                                        );
                                      })}
                                      <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                                        ...
                                      </span>
                                      <button
                                        onClick={() =>
                                          handlePageChange(totalPages)
                                        }
                                        className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                                      >
                                        {totalPages}
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                              <button
                                onClick={handleNextPage}
                                disabled={currentPage === totalPages}
                                className="relative inline-flex items-center px-3 py-2 rounded-r-md text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <span className="sr-only">Next</span>
                                <FaChevronRight className="h-4 w-4" />
                              </button>
                            </nav>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="border-[1px] border-gray-300 rounded-lg p-6 text-center">
                      <p className="text-gray-500">
                        {searchQuery
                          ? "Tidak ada hasil pencarian"
                          : "Tidak ada pengguna dengan jabatan ini"}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Right section: Permissions */}
              <div className="space-y-4">
                <div>
                  <label className="block text-gray-700 text-lg font-bold mb-4">
                    Permissions
                  </label>

                  {Object.entries(permissionCategories).map(
                    ([categoryName, permKeys]) => (
                      <div
                        key={categoryName}
                        className="mb-4 border-[1px] border-gray-300 p-4 rounded-lg shadow-sm"
                      >
                        <h3 className="text-md font-semibold mb-2">
                          {categoryName}
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 sm:gap-x-6 gap-y-3">
                          {permKeys.map((permKey) => (
                            <div
                              key={permKey}
                              className="flex items-center justify-between"
                            >
                              <span className="text-sm text-gray-700 flex-1">
                                {getPermissionLabel(permKey)}
                              </span>
                              <label className="relative inline-flex items-center ml-2 flex-shrink-0">
                                <input
                                  type="checkbox"
                                  checked={permissions[permKey] || false}
                                  disabled
                                  className="sr-only peer"
                                />
                                <div
                                  className={`w-11 h-6 rounded-full peer ${
                                    permissions[permKey]
                                      ? "bg-blue-500"
                                      : "bg-gray-200"
                                  }`}
                                >
                                  <div
                                    className={`absolute top-[2px] left-[2px] bg-white rounded-full h-5 w-5 transition-all ${
                                      permissions[permKey]
                                        ? "translate-x-full"
                                        : "translate-x-0"
                                    }`}
                                  ></div>
                                </div>
                              </label>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default DetailJabatan;
