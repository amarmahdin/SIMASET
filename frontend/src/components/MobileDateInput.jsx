import React, { useRef } from "react";
import { FaCalendarAlt, FaChevronDown } from "react-icons/fa";

const formatDate = (value, type) => {
  if (!value) return "";
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    if (type === "datetime-local") {
      return d.toLocaleString("id-ID", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    }
    return d.toLocaleDateString("id-ID", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return value;
  }
};

const MobileDateInput = ({
  value,
  onChange,
  placeholder = "Pilih tanggal",
  disabled = false,
  className = "",
  type = "date", // 'date' | 'datetime-local'
  min,
  max,
  showActions = true,
}) => {
  const inputRef = useRef(null);

  const openPicker = () => {
    if (disabled) return;
    if (inputRef.current)
      inputRef.current.showPicker
        ? inputRef.current.showPicker()
        : inputRef.current.click();
  };

  const toTodayValue = () => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    if (type === "datetime-local") {
      const hh = String(d.getHours()).padStart(2, "0");
      const mi = String(d.getMinutes()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
    }
    return `${yyyy}-${mm}-${dd}`;
  };

  return (
    <div className={`relative w-full min-w-0 ${className}`}>
      {/* Hidden native input (opens system date picker) */}
      <input
        ref={inputRef}
        type={type}
        value={value || ""}
        min={min}
        max={max}
        onChange={(e) => onChange && onChange(e.target.value)}
        disabled={disabled}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Visible trigger styled like custom dropdown */}
      <button
        type="button"
        onClick={openPicker}
        className={`w-full max-w-full h-10 px-3 py-2 border border-gray-300 rounded-md bg-white text-left focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent ${
          disabled
            ? "cursor-not-allowed bg-gray-100 text-gray-400"
            : "cursor-pointer text-gray-800"
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FaCalendarAlt className="text-[#1F5AAD]" />
            <span className="block truncate">
              {value ? (
                formatDate(value, type)
              ) : (
                <span className="text-gray-400">{placeholder}</span>
              )}
            </span>
          </div>
          <FaChevronDown className="text-gray-400" />
        </div>
      </button>

      {/* Quick actions */}
      {!disabled && showActions && (
        <div className="mt-2 flex justify-between text-xs">
          <button
            type="button"
            onClick={() => onChange && onChange("")}
            className="px-2 py-1 text-gray-600 hover:text-gray-800"
          >
            Bersihkan
          </button>
          <button
            type="button"
            onClick={() => onChange && onChange(toTodayValue())}
            className="px-2 py-1 text-[#1F5AAD] hover:underline"
          >
            Hari ini
          </button>
        </div>
      )}
    </div>
  );
};

export default MobileDateInput;
