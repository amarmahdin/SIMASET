import React, { useState, useEffect, useCallback, useMemo } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useParams, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { checkAuth } from "../features/authSlice";
import Layout from "../pages/Layout";
import ConfirmModal from "./ConfirmModal";
import { FaSave } from "react-icons/fa";

const EditJabatan = ({ roleId: propRoleId, onClose }) => {
  const { id: paramId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const roleId = propRoleId || paramId;
  const [formData, setFormData] = useState({
    name: "",
    atasan: "",
  });

  // Individual permissions with toggle switches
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

  // State untuk ConfirmModal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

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
      } catch (error) {
        alert(error.message);
      } finally {
        setLoading(false);
      }
    };

    fetchRoleAndPermissions();
  }, [roleId, permissionKeyToName]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Handle individual permission toggle with logic for Dashboard Management
  const handlePermissionToggle = useCallback((permKey) => {
    setPermissions((prev) => {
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

  const handleSubmit = (e) => {
    e.preventDefault();
    setShowEditModal(true);
  };

  const confirmEdit = async () => {
    setEditLoading(true);
    try {
      // Update role
      const roleResponse = await fetch(
        apiUrl(`/roles/${roleId}`),
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(formData),
        }
      );
      if (!roleResponse.ok) throw new Error("Gagal mengupdate jabatan");

      // Collect selected permissions
      const selectedPermNames = [];
      Object.entries(permissions).forEach(([permKey, enabled]) => {
        if (enabled) {
          selectedPermNames.push(permissionKeyToName[permKey]);
        }
      });

      // Update permissions using correct API
      const permResponse = await fetch(
        apiUrl(`/roles/${roleId}/permissions`),
        {
          method: "PUT",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ permissionNames: selectedPermNames }),
        }
      );
      if (!permResponse.ok) {
        const errorData = await permResponse.json();
        throw new Error(errorData.message || "Gagal mengupdate izin");
      }

      // Use the response from PUT to update the toggle states
      const updatedRolePermData = await permResponse.json();

      // updatedRolePermData is an array of permission names
      const updatedPermNames = Array.isArray(updatedRolePermData)
        ? updatedRolePermData
        : [];

      // Update individual permissions
      const updatedPermissions = {};
      Object.keys(permissionKeyToName).forEach((permKey) => {
        const permName = permissionKeyToName[permKey];
        const isEnabled = updatedPermNames.includes(permName);
        updatedPermissions[permKey] = isEnabled;
      });

      // Update state after submit to reflect the changes
      setPermissions(updatedPermissions);

      // Refresh the current user's permissions in Redux store
      await dispatch(checkAuth());

      setShowEditModal(false);

      if (onClose) {
        onClose();
      } else {
        navigate("/jabatan");
      }
    } catch (error) {
      console.error("Error updating jabatan:", error);
      setShowEditModal(false);
    } finally {
      setEditLoading(false);
    }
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
          <div className="flex">
            <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
            <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
              Edit Jabatan
            </h1>
          </div>
          <h1 className="text-[#9C9C9C] ml-4 mt-1">Edit Data Jabatan</h1>

          <div className="">
            <div className="p-4 space-y-4">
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
                                  checked={permissions[permKey] || false}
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
                  type="button"
                  onClick={handleSubmit}
                  className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white text-sm font-semibold px-4 py-2 rounded cursor-pointer focus:outline-none focus:shadow-outline flex items-center justify-center"
                >
                  <FaSave className="mr-2" />
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onClose) {
                      onClose();
                    } else {
                      navigate("/jabatan");
                    }
                  }}
                  className="bg-gray-500 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2 rounded cursor-pointer focus:outline-none focus:shadow-outline flex items-center justify-center"
                >
                  Batal
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ConfirmModal untuk Edit Jabatan */}
      <ConfirmModal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        onConfirm={confirmEdit}
        title="Simpan Perubahan"
        message={`Apakah Anda yakin ingin menyimpan perubahan pada jabatan "${formData.name}"?`}
        type="info"
        action="edit"
        confirmText="Simpan"
        cancelText="Batal"
        loading={editLoading}
      />
    </Layout>
  );
};

export default EditJabatan;
