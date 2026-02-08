import React, { useState, useCallback } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import Layout from "../pages/Layout";
import { useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { hasPermission } from "../utils/permissions";
import { checkAuth } from "../features/authSlice";
import ConfirmModal from "./ConfirmModal";
import { FaSave } from "react-icons/fa";

const AddJabatan = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { permissions, role } = useSelector((state) => state.auth);
  const [formData, setFormData] = useState({
    name: "",
    atasan: "",
  });

  // Individual permissions with toggle switches
  const [permissionsState, setPermissionsState] = useState({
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
  const permissionKeyToName = {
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
  };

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

  // State untuk ConfirmModal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addLoading, setAddLoading] = useState(false);
  const [validationError, setValidationError] = useState(null);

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

  // Handle individual permission toggle with logic for Dashboard Management
  const handlePermissionToggle = useCallback((permKey) => {
    setPermissionsState((prev) => {
      const newValue = !prev[permKey];

      // Create new permissions object with only the changed permission
      const updatedPermissions = {
        ...prev,
        [permKey]: newValue,
      };

      // Logic for Dashboard Management permissions
      const dashboardPerms = [
        "viewCountUsers",
        "viewCountTotalRequest",
        "viewCountCars",
        "viewCountPendingRequest",
      ];

      // If toggling any dashboard permission on, ensure main dashboard menu permission is on
      if (dashboardPerms.includes(permKey) && newValue) {
        updatedPermissions["viewCountUsers"] = true;
      }

      return updatedPermissions;
    });
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Clear validation error when user starts typing
    if (validationError) {
      setValidationError(null);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setValidationError(null);

    // Validation
    if (!formData.name.trim()) {
      setValidationError("Nama jabatan harus diisi");
      return;
    }

    setShowAddModal(true);
  };

  const confirmAdd = async () => {
    setAddLoading(true);
    try {
      // Collect selected permissions
      const selectedPermNames = [];
      Object.entries(permissionsState).forEach(([permKey, enabled]) => {
        if (enabled) {
          selectedPermNames.push(permissionKeyToName[permKey]);
        }
      });

      // Prepare data dengan parent_id dan permissionNames
      // Note: Backend menggunakan parent_id, tapi form menggunakan atasan untuk konsistensi dengan EditJabatan
      const requestData = {
        name: formData.name.trim(),
        description: null, // EditJabatan tidak punya description field
        parent_id: formData.atasan.trim() || null, // Map dari atasan ke parent_id
        permissionNames: selectedPermNames,
      };

      const response = await fetch(apiUrl("/roles"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestData),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.msg || "Gagal menambahkan jabatan");
      }

      // Refresh the current user's permissions in Redux store
      await dispatch(checkAuth());

      setShowAddModal(false);
      // Redirect ke halaman Jabatan setelah berhasil
      navigate("/jabatan");
    } catch (error) {
      setValidationError(error.message);
      setShowAddModal(false);
    } finally {
      setAddLoading(false);
    }
  };

  return (
    <Layout>
      {!hasPermission(permissions, "create role", role) ? (
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">
              Akses Ditolak
            </h1>
            <p className="text-gray-600">
              Anda tidak memiliki izin untuk menambahkan jabatan.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-[8px] min-h-screen">
            <div className="flex">
              <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
              <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
                Tambah Jabatan
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] ml-4 mt-1">Tambah Jabatan Baru</h1>

            <div className="">
              <div className="p-4 space-y-4">
                {validationError && (
                  <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
                    {validationError}
                  </div>
                )}

                <form onSubmit={handleSubmit}>
                  {/* Left section: Nama Jabatan, Atasan */}
                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor="name"
                        className="text-gray-700 text-sm font-bold mb-1 flex"
                      >
                        Nama Jabatan <p className="text-red-500 ml-1">*</p>
                      </label>
                      <input
                        type="text"
                        id="name"
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        className="shadow appearance-none border rounded py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                        required
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="atasan"
                        className="text-gray-700 text-sm font-bold mb-1 flex"
                      >
                        Atasan
                      </label>
                      <input
                        type="text"
                        id="atasan"
                        name="atasan"
                        value={formData.atasan}
                        onChange={handleChange}
                        className="shadow appearance-none border rounded py-2 px-3 text-gray-700 leading-tight placeholder:Tidak ada (induk utama) focus:outline-none focus:shadow-outline"
                      />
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
                                  <label className="relative inline-flex items-center cursor-pointer ml-2 flex-shrink-0">
                                    <input
                                      type="checkbox"
                                      checked={
                                        permissionsState[permKey] || false
                                      }
                                      onChange={() =>
                                        handlePermissionToggle(permKey)
                                      }
                                      className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                                  </label>
                                </div>
                              ))}
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end space-x-4 mt-4 pt-4 border-t border-gray-200">
                    <button
                      type="submit"
                      className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white text-sm font-semibold px-4 py-2 rounded cursor-pointer focus:outline-none focus:shadow-outline flex items-center justify-center"
                    >
                      <FaSave className="mr-2" />
                      Tambah Jabatan
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate("/jabatan")}
                      className="bg-gray-500 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2 rounded cursor-pointer focus:outline-none focus:shadow-outline flex items-center justify-center"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>

          <ConfirmModal
            isOpen={showAddModal}
            onClose={() => {
              setShowAddModal(false);
              setValidationError(null);
            }}
            onConfirm={confirmAdd}
            title="Tambah Jabatan"
            message={`Apakah Anda yakin ingin menambahkan jabatan "${formData.name}"?`}
            type="info"
            action="add"
            confirmText="Tambah"
            cancelText="Batal"
            loading={addLoading}
          />
        </>
      )}
    </Layout>
  );
};

export default AddJabatan;
