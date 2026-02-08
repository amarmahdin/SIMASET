import React, { useState, useEffect, useCallback, useMemo } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useParams, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { checkAuth } from "../features/authSlice";
import Layout from "./Layout";
import { FaSave } from "react-icons/fa";
import ConfirmModal from "../components/ConfirmModal";

const ManageUserPermissions = () => {
  const { roleId, userId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [roleName, setRoleName] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingUserId, setSavingUserId] = useState(null);
  const [showSaveModal, setShowSaveModal] = useState(false);

  // Role permissions (permissions bawaan dari jabatan)
  const [rolePermissions, setRolePermissions] = useState([]);

  // Permissions state untuk setiap user (keyed by userId) - hanya custom permissions
  const [usersPermissions, setUsersPermissions] = useState({});

  // Permission key to name mapping
  const permissionKeyToName = useMemo(
    () => ({
      viewCountUsers: "view count users",
      viewCountTotalRequest: "view count total request",
      viewCountCars: "view count cars",
      viewCountPendingRequest: "view count pending request",
      usersMenu: "users menu",
      editUser: "edit user",
      viewUsers: "view users",
      showUser: "show user",
      createUser: "create user",
      deleteUser: "delete user",
      rolesMenu: "roles menu",
      editRole: "edit role",
      viewRoles: "view roles",
      showRole: "show role",
      createRole: "create role",
      deleteRole: "delete role",
      carsMenu: "cars menu",
      editCar: "edit car",
      viewCars: "view cars",
      showCar: "show car",
      createCar: "create car",
      deleteCar: "delete car",
      requestsMenu: "requests menu",
      editRequest: "edit request",
      viewRequest: "view request",
      detailRequest: "detail request",
      createRequest: "create request",
      deleteRequest: "delete request",
      myRequestMenu: "my request menu",
      myCreateRequest: "my create request",
      myDeleteRequest: "my delete request",
      myViewRequest: "my view request",
      myEditRequest: "my edit request",
      myRequestHistory: "my request history",
      myDetailRequest: "my detail request",
      viewPengajuan: "view pengajuan",
      carCoordinatorsMenu: "car coordinators menu",
      viewDrivers: "view drivers",
      driversMenu: "drivers menu",
      viewDriversDashboard: "view drivers dashboard",
    }),
    []
  );

  // Permission categories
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

  // Get permission label for display
  const getPermissionLabel = (permKey) => {
    const permName = permissionKeyToName[permKey];
    if (!permName) return permKey;

    return permName
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  // Fetch role and users with this role
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);

      // Fetch role details
      const roleResponse = await fetch(
        apiUrl(`/roles/${roleId}`),
        {
          credentials: "include",
        }
      );
      if (!roleResponse.ok) throw new Error("Failed to fetch role");
      const roleData = await roleResponse.json();
      setRoleName(roleData.name || "");

      // Fetch role permissions
      const rolePermsResponse = await fetch(
        apiUrl(`/roles/${roleId}/permissions`),
        {
          credentials: "include",
        }
      );
      let currentRolePermissions = [];
      if (rolePermsResponse.ok) {
        const rolePermsData = await rolePermsResponse.json();
        currentRolePermissions = Array.isArray(rolePermsData)
          ? rolePermsData
          : [];
        setRolePermissions(currentRolePermissions);
      } else {
        setRolePermissions([]);
      }

      // Fetch all users
      const usersResponse = await fetch(apiUrl("/users"), {
        credentials: "include",
      });
      if (!usersResponse.ok) throw new Error("Failed to fetch users");
      const usersData = await usersResponse.json();

      // Filter users by role
      let filteredUsers = usersData.filter(
        (user) => user.role && user.role.name === roleData.name
      );

      // If userId is provided, filter to show only that user
      if (userId) {
        filteredUsers = filteredUsers.filter((user) => user.uuid === userId);
      }

      setUsers(filteredUsers);

      // Fetch permissions for each user - initialize dengan semua permissions termasuk dari role
      const permissionsMap = {};
      for (const user of filteredUsers) {
        try {
          const permResponse = await fetch(
            apiUrl(`/users/${user.uuid}/permissions`),
            { credentials: "include" }
          );
          if (permResponse.ok) {
            const permNames = await permResponse.json();
            const allPermNames = Array.isArray(permNames) ? permNames : [];
            // Initialize semua permissions berdasarkan user permissions dan role permissions
            const userPerms = {};
            Object.keys(permissionKeyToName).forEach((permKey) => {
              const permName = permissionKeyToName[permKey];
              // Aktif jika ada di user permissions atau di role permissions
              userPerms[permKey] =
                allPermNames.includes(permName) ||
                currentRolePermissions.includes(permName);
            });
            permissionsMap[user.uuid] = userPerms;
          } else {
            // Default: hanya permissions dari role yang aktif
            const userPerms = {};
            Object.keys(permissionKeyToName).forEach((permKey) => {
              const permName = permissionKeyToName[permKey];
              userPerms[permKey] = currentRolePermissions.includes(permName);
            });
            permissionsMap[user.uuid] = userPerms;
          }
        } catch (err) {
          console.error(
            `Error fetching permissions for user ${user.uuid}:`,
            err
          );
          // Default: hanya permissions dari role yang aktif
          const userPerms = {};
          Object.keys(permissionKeyToName).forEach((permKey) => {
            const permName = permissionKeyToName[permKey];
            userPerms[permKey] = currentRolePermissions.includes(permName);
          });
          permissionsMap[user.uuid] = userPerms;
        }
      }
      setUsersPermissions(permissionsMap);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching data:", err);
    } finally {
      setLoading(false);
    }
  }, [roleId, userId, permissionKeyToName]);

  useEffect(() => {
    fetchData();
  }, [fetchData, userId]);

  // Helper function: check if permission is from role
  const isPermissionFromRole = (permKey) => {
    const permName = permissionKeyToName[permKey];
    return rolePermissions.includes(permName);
  };

  // Helper function: get combined permission state (role + custom) for display
  const getPermissionState = (userId, permKey) => {
    // Gunakan state dari usersPermissions yang sudah di-initialize dengan benar
    const checked = usersPermissions[userId]?.[permKey] || false;
    return {
      checked: checked,
      disabled: false, // Sekarang semua permissions bisa di-toggle
    };
  };

  // Handle permission toggle for specific user
  const handlePermissionToggle = (userId, permKey) => {
    setUsersPermissions((prev) => ({
      ...prev,
      [userId]: {
        ...prev[userId],
        [permKey]: !prev[userId]?.[permKey],
      },
    }));
  };

  // Removed unused single-user save handler to satisfy lint

  // Save permissions for all users (semua permissions yang aktif, termasuk dari role)
  const handleSaveAll = async () => {
    setSavingUserId("all");
    setShowSaveModal(false);
    try {
      const savePromises = users.map(async (user) => {
        const userPerms = usersPermissions[user.uuid] || {};
        // Ambil semua permissions yang diaktifkan (termasuk yang dari role)
        const allPermissionNames = Object.keys(userPerms)
          .filter((permKey) => userPerms[permKey]) // Hanya yang dicentang
          .map((permKey) => permissionKeyToName[permKey])
          .filter((name) => name != null); // Filter null values

        const response = await fetch(
          apiUrl(`/users/${user.uuid}/permissions`),
          {
            method: "PUT",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              permissionNames: allPermissionNames,
            }),
          }
        );

        if (!response.ok) {
          throw new Error(`Failed to update permissions for user ${user.name}`);
        }
      });

      await Promise.all(savePromises);

      // Refresh data
      await fetchData();
      dispatch(checkAuth());

      // Navigate to detail jabatan after successful save
      navigate(`/jabatan/detail/${roleId}`);
    } catch (err) {
      console.error("Error saving permissions:", err);
      alert("Gagal menyimpan permissions. Silakan coba lagi.");
      setSavingUserId(null);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            Error: {error}
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className="flex">
          <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
          <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
            Manage Permissions Per User
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          Jabatan: {roleName}{" "}
          {userId
            ? `- User Individu`
            : `- ${users.length} User${users.length !== 1 ? "s" : ""}`}
        </h1>

        <div className="p-6">
          {users.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              Tidak ada user dengan jabatan ini
            </div>
          ) : (
            <div className="space-y-8">
              {users.map((user) => (
                <div
                  key={user.uuid}
                  className="border-[1px] border-gray-300 rounded-lg p-6 shadow-sm"
                >
                  <div className="mb-4">
                    <div>
                      <h2 className="text-lg font-bold text-gray-800">
                        {user.name}
                      </h2>
                      <p className="text-sm text-gray-500">
                        {user.email} • {user.nip || "N/A"}
                      </p>
                    </div>
                  </div>

                  <div className="mb-4">
                    <p className="text-sm text-gray-500 mb-2">
                      Semua Permissions (Permissions dari jabatan ditandai
                      dengan warna abu-abu)
                    </p>
                  </div>

                  <div className="space-y-4">
                    {Object.entries(permissionCategories).map(
                      ([categoryName, permKeys]) => (
                        <div
                          key={categoryName}
                          className="border-[1px] border-gray-200 p-4 rounded-lg"
                        >
                          <h3 className="text-md font-semibold mb-3">
                            {categoryName}
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 sm:gap-x-6 gap-y-3">
                            {permKeys.map((permKey) => {
                              const permState = getPermissionState(
                                user.uuid,
                                permKey
                              );
                              const isFromRole = isPermissionFromRole(permKey);
                              return (
                                <div
                                  key={permKey}
                                  className="flex items-center justify-between"
                                >
                                  <span
                                    className={`text-sm flex-1 ${
                                      isFromRole
                                        ? "text-gray-500"
                                        : "text-gray-700"
                                    }`}
                                  >
                                    {getPermissionLabel(permKey)}
                                    {isFromRole && (
                                      <span className="ml-2 text-xs text-gray-400">
                                        (dari jabatan)
                                      </span>
                                    )}
                                  </span>
                                  <label className="relative inline-flex items-center ml-2 flex-shrink-0 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={permState.checked}
                                      onChange={() =>
                                        handlePermissionToggle(
                                          user.uuid,
                                          permKey
                                        )
                                      }
                                      className="sr-only peer"
                                    />
                                    <div className="w-11 h-6 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 peer-checked:bg-blue-500"></div>
                                  </label>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Submit Buttons */}
        <div className="flex justify-end space-x-4 p-6 border-t border-gray-200">
          <button
            type="button"
            onClick={() => setShowSaveModal(true)}
            disabled={savingUserId === "all"}
            className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FaSave className="mr-2" />
            {savingUserId === "all" ? "Menyimpan..." : "Simpan"}
          </button>
          <button
            type="button"
            onClick={() => navigate(`/jabatan/detail/${roleId}`)}
            className="bg-gray-500 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
          >
            Batal
          </button>
        </div>

        {/* ConfirmModal untuk Save */}
        <ConfirmModal
          isOpen={showSaveModal}
          onClose={() => setShowSaveModal(false)}
          onConfirm={handleSaveAll}
          title="Simpan Permissions"
          message={`Apakah Anda yakin ingin menyimpan permissions untuk semua user di jabatan "${roleName}"?`}
          type="info"
          action="edit"
          confirmText="Simpan"
          cancelText="Batal"
          loading={savingUserId === "all"}
        />
      </div>
    </Layout>
  );
};

export default ManageUserPermissions;
