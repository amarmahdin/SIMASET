import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import {
  FaTimes,
  FaUser,
  FaEnvelope,
  FaIdCard,
  FaBriefcase,
  FaSignOutAlt,
  FaCog,
} from "react-icons/fa";
import { logout } from "../features/authSlice";
import SettingPopup from "./SettingPopup";
import { apiUrl } from "../utils/apiBase";

const ProfilePopup = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, role } = useSelector((state) => state.auth);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showSettingPopup, setShowSettingPopup] = useState(false);
  const popupRef = useRef(null);

  // Check if user is Admin (Superadmin, Administrator, or HRD)
  const isAdmin = role === "Superadmin" || role === "Administrator" || role === "Human Resource Development";

  useEffect(() => {
    if (isOpen && user?.uuid) {
      (async () => {
        try {
          setLoading(true);
          const response = await fetch(
            apiUrl(`/users/${user.uuid}`),
            {
              credentials: "include",
            }
          );
          if (!response.ok) {
            throw new Error("Failed to fetch user data");
          }
          const data = await response.json();
          setUserData(data);
        } catch (error) {
          console.error("Error fetching user data:", error);
          setUserData(user);
        } finally {
          setLoading(false);
        }
      })();
    }
  }, [isOpen, user?.uuid, user]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (popupRef.current && !popupRef.current.contains(event.target)) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose]);

  const handleLogout = async () => {
    try {
      await dispatch(logout()).unwrap();
      onClose();
      navigate("/login");
    } catch (error) {
      console.error("Logout error:", error);
      // Force logout even if API fails
      onClose();
      navigate("/login");
    }
  };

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
    return roleMap[role] || role || "User";
  };

  // Always render - use conditional rendering in JSX instead of early return
  // This ensures hooks are always called with the same number every render
  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.1)" }}
    >
      <div
        ref={popupRef}
        className="bg-white rounded-xl p-6 w-96 max-w-sm mx-4 shadow-2xl border border-gray-100 transform transition-all duration-300 ease-in-out"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-gray-800">Profile</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-gray-100"
          >
            <FaTimes className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Content */}
        <div className="space-y-4">
          {/* Profile Photo */}
          <div className="flex justify-center mb-6">
            <div className="relative">
              <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center shadow-lg">
                {userData?.url || user?.url ? (
                  <img
                    src={userData?.url || user.url}
                    alt="Profile"
                    className="w-24 h-24 rounded-full object-cover"
                  />
                ) : (
                  <FaUser className="w-10 h-10 text-white" />
                )}
              </div>
              <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-green-500 rounded-full border-2 border-white"></div>
            </div>
          </div>

          {/* User Information */}
          <div className="space-y-4">
            {/* NIP */}
            <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
              <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                <FaIdCard className="w-4 h-4 text-blue-600" />
              </div>
              <div className="flex-1">
                <p className="text-xs text-gray-500 uppercase tracking-wide">
                  NIP
                </p>
                {loading ? (
                  <div className="h-4 bg-gray-200 rounded animate-pulse"></div>
                ) : (
                  <p className="text-sm font-medium text-gray-800">
                    {userData?.nip || user?.nip || "-"}
                  </p>
                )}
              </div>
            </div>

            {/* Nama */}
            <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
              <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                <FaUser className="w-4 h-4 text-green-600" />
              </div>
              <div className="flex-1">
                <p className="text-xs text-gray-500 uppercase tracking-wide">
                  Nama
                </p>
                {loading ? (
                  <div className="h-4 bg-gray-200 rounded animate-pulse"></div>
                ) : (
                  <p className="text-sm font-medium text-gray-800">
                    {userData?.name || user?.name || "-"}
                  </p>
                )}
              </div>
            </div>

            {/* Email */}
            <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
              <div className="w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center">
                <FaEnvelope className="w-4 h-4 text-purple-600" />
              </div>
              <div className="flex-1">
                <p className="text-xs text-gray-500 uppercase tracking-wide">
                  Email
                </p>
                {loading ? (
                  <div className="h-4 bg-gray-200 rounded animate-pulse"></div>
                ) : (
                  <p className="text-sm font-medium text-gray-800">
                    {userData?.email || user?.email || "-"}
                  </p>
                )}
              </div>
            </div>

            {/* Jabatan */}
            <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
              <div className="w-8 h-8 bg-orange-100 rounded-full flex items-center justify-center">
                <FaBriefcase className="w-4 h-4 text-orange-600" />
              </div>
              <div className="flex-1">
                <p className="text-xs text-gray-500 uppercase tracking-wide">
                  Jabatan
                </p>
                {loading ? (
                  <div className="h-4 bg-gray-200 rounded animate-pulse"></div>
                ) : (
                  <p className="text-sm font-medium text-gray-800">
                    {getRoleDisplayName(
                      userData?.role?.name || userData?.role || role
                    )}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex space-x-3 pt-4">
            {isAdmin && (
              <button
                onClick={() => {
                  setShowSettingPopup(true);
                }}
                className="flex-1 flex items-center justify-center space-x-2 bg-[#39AD1F] text-white py-2.5 px-4 rounded-lg hover:bg-[#2d8518] transition-colors font-medium cursor-pointer"
              >
                <FaCog className="w-4 h-4" />
                <span>Setting</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="flex-1 flex items-center justify-center space-x-2 bg-red-600 text-white py-2.5 px-4 rounded-lg hover:bg-red-700 transition-colors font-medium cursor-pointer"
            >
              <FaSignOutAlt className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </div>

      {/* Setting Popup */}
      <SettingPopup
        isOpen={showSettingPopup}
        onClose={() => setShowSettingPopup(false)}
      />
    </div>
  );
};

export default ProfilePopup;
