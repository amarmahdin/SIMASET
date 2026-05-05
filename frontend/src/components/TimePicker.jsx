import React, { useEffect, useMemo, useRef, useState } from "react";
import { FaClock, FaChevronUp, FaChevronDown } from "react-icons/fa";

const pad = (n) => String(n).padStart(2, "0");

const TimePicker = ({
  value, // 'HH:mm'
  onChange,
  placeholder = "Pilih jam",
  disabled = false,
  className = "",
  stepMinutes = 15,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const selected = useMemo(() => value || "", [value]);
  const selHour = selected ? selected.split(":")[0] : "";
  const selMinute = selected ? selected.split(":")[1] : "";
  const [tempHour, setTempHour] = useState("00");
  const [tempMinute, setTempMinute] = useState("00");

  useEffect(() => {
    const onClick = (e) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    if (open) {
      setTempHour(selHour || "00");
      setTempMinute(selMinute || "00");
    }
  }, [open, selHour, selMinute]);

  const apply = (h, m) => {
    if (disabled) return;
    const next = `${pad(Number(h))}:${pad(Number(m))}`;
    onChange && onChange(next);
    setOpen(false);
  };

  const handleHourInput = (val) => {
    const n = Math.max(0, Math.min(23, Number(val.replace(/\D/g, ""))));
    setTempHour(pad(Number.isNaN(n) ? 0 : n));
  };

  const handleMinuteInput = (val) => {
    const n = Math.max(0, Math.min(59, Number(val.replace(/\D/g, ""))));
    setTempMinute(pad(Number.isNaN(n) ? 0 : n));
  };

  const incHour = () => {
    const next = (Number(tempHour) + 1) % 24;
    setTempHour(pad(next));
  };

  const decHour = () => {
    const next = (Number(tempHour) + 23) % 24;
    setTempHour(pad(next));
  };

  const incMinute = () => {
    const next = (Number(tempMinute) + stepMinutes) % 60;
    setTempMinute(pad(next));
  };

  const decMinute = () => {
    let next = Number(tempMinute) - stepMinutes;
    while (next < 0) next += 60;
    setTempMinute(pad(next % 60));
  };

  const handleDirectInput = (e) => {
    const inputValue = e.target.value;

    // Allow user to type freely - accept any input
    // Formatting will happen on blur
    if (onChange) {
      onChange(inputValue);
    }
  };

  const handleInputBlur = (e) => {
    // When user leaves the field, format the value
    const inputValue = e.target.value.trim();
    const cleaned = inputValue.replace(/[^\d:]/g, "");

    if (!cleaned || cleaned.length === 0) {
      onChange && onChange("");
      return;
    }

    // If user typed format like "14:30"
    if (cleaned.includes(":")) {
      const parts = cleaned.split(":");
      if (parts.length === 2) {
        const h = Math.max(0, Math.min(23, Number(parts[0]) || 0));
        const m = Math.max(0, Math.min(59, Number(parts[1]) || 0));
        const formatted = `${pad(h)}:${pad(m)}`;
        onChange && onChange(formatted);
      } else if (parts.length === 1 && parts[0].length > 0) {
        // Only hour part, format as HH:00
        const h = Math.max(0, Math.min(23, Number(parts[0]) || 0));
        const formatted = `${pad(h)}:00`;
        onChange && onChange(formatted);
      }
    } else if (cleaned.length === 4) {
      // Format HHmm (e.g., "1430" -> "14:30")
      const h = Math.max(0, Math.min(23, Number(cleaned.substring(0, 2)) || 0));
      const m = Math.max(0, Math.min(59, Number(cleaned.substring(2, 4)) || 0));
      const formatted = `${pad(h)}:${pad(m)}`;
      onChange && onChange(formatted);
    } else if (cleaned.length === 3) {
      // Format Hmm (e.g., "930" -> "09:30")
      const h = Math.max(0, Math.min(23, Number(cleaned.substring(0, 1)) || 0));
      const m = Math.max(0, Math.min(59, Number(cleaned.substring(1, 3)) || 0));
      const formatted = `${pad(h)}:${pad(m)}`;
      onChange && onChange(formatted);
    } else if (cleaned.length === 2) {
      // Format as HH:00
      const h = Math.max(0, Math.min(23, Number(cleaned) || 0));
      const formatted = `${pad(h)}:00`;
      onChange && onChange(formatted);
    } else if (cleaned.length === 1) {
      // Format as 0H:00
      const h = Math.max(0, Math.min(23, Number(cleaned) || 0));
      const formatted = `${pad(h)}:00`;
      onChange && onChange(formatted);
    }
  };

  const handleInputFocus = () => {
    if (!disabled) {
      // Don't auto-open dropdown on focus, let user type directly
      // User can click the clock icon to open dropdown
    }
  };

  const handleInputClick = (e) => {
    // Don't toggle dropdown on single click - let user type directly
    // Just stop propagation to prevent closing if already open
    e.stopPropagation();
  };

  const handleInputDoubleClick = () => {
    if (!disabled) {
      // Double-click to toggle dropdown
      setOpen((o) => !o);
    }
  };

  const handleIconClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) {
      setOpen((o) => !o);
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full min-w-0 ${className}`}>
      <div className="relative">
        <input
          type="text"
          value={selected}
          onChange={handleDirectInput}
          onBlur={handleInputBlur}
          onFocus={handleInputFocus}
          onClick={handleInputClick}
          onDoubleClick={handleInputDoubleClick}
          placeholder={placeholder}
          disabled={disabled}
          inputMode="numeric"
          pattern="[0-9:]*"
          maxLength={10}
          readOnly={false}
          autoComplete="off"
          className={`w-full max-w-full h-10 pl-3 pr-10 py-2 border rounded-md bg-white text-left focus:outline-none focus:ring-2 focus:ring-[#39AD1F] cursor-text ${
            disabled
              ? "cursor-not-allowed bg-gray-100 text-gray-400 border-gray-300"
              : selected
              ? "border-[#39AD1F] text-gray-800"
              : "border-gray-300 text-gray-800"
          }`}
        />
        <div
          className="absolute right-3 top-1/2 transform -translate-y-1/2 cursor-pointer z-10"
          onClick={handleIconClick}
        >
          <FaClock className="text-[#2d8518]" />
        </div>
      </div>

      {open && (
        <div className="absolute z-50 mt-1 w-[250px] rounded-md border border-gray-200 bg-white shadow-lg p-2">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs text-gray-600">Waktu</div>
            <div className="font-semibold text-[#2d8518] text-sm">{`${tempHour}:${tempMinute}`}</div>
          </div>
          <div className="border rounded-md p-2">
            <div className="text-[11px] text-gray-600 mb-2">Jam & Menit</div>
            <div className="flex items-center justify-center gap-1.5">
              <div className="flex items-center">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={2}
                  value={tempHour}
                  onChange={(e) => handleHourInput(e.target.value)}
                  onBlur={(e) => handleHourInput(e.target.value)}
                  className="w-12 h-8 text-lg font-semibold text-center border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#39AD1F]"
                />
                <div className="flex flex-col ml-1">
                  <button
                    type="button"
                    onClick={incHour}
                    className="h-4 w-6 flex items-center justify-center border border-gray-200 rounded-md bg-white hover:bg-gray-50"
                  >
                    <FaChevronUp className="text-xs" />
                  </button>
                  <button
                    type="button"
                    onClick={decHour}
                    className="h-4 w-6 flex items-center justify-center border border-gray-200 rounded-md bg-white hover:bg-gray-50 mt-0.5"
                  >
                    <FaChevronDown className="text-xs" />
                  </button>
                </div>
              </div>
              <span className="text-lg font-semibold">:</span>
              <div className="flex items-center">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={2}
                  value={tempMinute}
                  onChange={(e) => handleMinuteInput(e.target.value)}
                  onBlur={(e) => handleMinuteInput(e.target.value)}
                  className="w-12 h-8 text-lg font-semibold text-center border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#39AD1F]"
                />
                <div className="flex flex-col ml-1">
                  <button
                    type="button"
                    onClick={incMinute}
                    className="h-4 w-6 flex items-center justify-center border border-gray-200 rounded-md bg-white hover:bg-gray-50"
                  >
                    <FaChevronUp className="text-xs" />
                  </button>
                  <button
                    type="button"
                    onClick={decMinute}
                    className="h-4 w-6 flex items-center justify-center border border-gray-200 rounded-md bg-white hover:bg-gray-50 mt-0.5"
                  >
                    <FaChevronDown className="text-xs" />
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="flex justify-end mt-2 text-sm">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onChange && onChange("");
                  setOpen(false);
                }}
                className="px-2 py-1 text-gray-600 hover:text-gray-800"
              >
                Bersihkan
              </button>
              <button
                type="button"
                onClick={() => {
                  const d = new Date();
                  const hh = pad(d.getHours());
                  const mm = pad(
                    Math.floor(d.getMinutes() / stepMinutes) * stepMinutes
                  );
                  onChange && onChange(`${hh}:${mm}`);
                  setOpen(false);
                }}
                className="px-2 py-1 text-[#2d8518] hover:underline"
              >
                Sekarang
              </button>
              <button
                type="button"
                onClick={() => apply(tempHour, tempMinute)}
                className="px-2 py-1 bg-[#39AD1F] text-white rounded-md"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TimePicker;
