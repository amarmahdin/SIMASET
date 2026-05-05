import React, { useState, useEffect, useMemo } from "react";
import {
  FaUpload,
  FaTrash,
  FaReceipt,
  FaCamera,
  FaTimes,
  FaCheck,
  FaWallet,
  FaMoneyBillWave,
  FaInfoCircle,
} from "react-icons/fa";
import ConfirmModal from "./ConfirmModal";
import { useSelector } from "react-redux";
import { compressImage, validateImage } from "../utils/imageCompression";
import { apiUrl, API_BASE } from "../utils/apiBase.js";

const ReimbursePopup = ({
  isOpen,
  onClose,
  onConfirm,
  currentTrip,
  initialData,
  endpoint = null,
  role = null,
}) => {
  // ALL HOOKS MUST BE CALLED BEFORE ANY CONDITIONAL LOGIC - THIS IS CRITICAL FOR HOOKS CONSISTENCY
  // Hook 1: useSelector
  const { user, role: authRole } = useSelector((state) => state.auth);
  const userRole = role || authRole;

  // Hooks 2-8: useState hooks (must be called in same order every render)
  const [receiptPhotos, setReceiptPhotos] = useState([]);
  const [fuelPhotos, setFuelPhotos] = useState([]);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [expenseLocation, setExpenseLocation] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [accountNumber, setAccountNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountOwnerName, setAccountOwnerName] = useState("");
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [hideMainModal, setHideMainModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sourceType, setSourceType] = useState("personal");
  const [walletInfo, setWalletInfo] = useState(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState(null);
  const [isCompressingReceipt, setIsCompressingReceipt] = useState(false);
  const [isCompressingFuel, setIsCompressingFuel] = useState(false);

  // Hook 10: useEffect (must be called after all state hooks)
  // Always call useEffect - don't conditionally skip it
  // IMPORTANT: Include all dependencies that are used inside useEffect to prevent stale closures
  useEffect(() => {
    // Only reset form if modal is opened
    if (isOpen) {
      // Reset form saat modal dibuka
      setReceiptPhotos([]);
      setFuelPhotos([]);
      setAmount("");
      setDescription("");
      setExpenseLocation("");
      setDate(new Date().toISOString().split("T")[0]);
      setHideMainModal(false);
      setSourceType("personal");
      setWalletError(null);
      setAccountNumber("");
      setBankName("");
      setAccountOwnerName("");
      setIsCompressingReceipt(false);
      setIsCompressingFuel(false);

      // Prefill jika datang dari notifikasi rejected
      if (initialData) {
        // amount
        if (initialData.amount != null) {
          try {
            const raw = Number(initialData.amount) || 0;
            setAmount(raw.toLocaleString("id-ID"));
          } catch {
            // Ignore errors
          }
        }
        if (initialData.source_type) {
          const normalized = initialData.source_type.toLowerCase();
          // Jika advance, ubah ke company_wallet karena sudah disatukan
          if (normalized === "advance") {
            setSourceType("company_wallet");
          } else if (["personal", "company_wallet"].includes(normalized)) {
            setSourceType(normalized);
          }
        }
        // description (fallback description_text)
        if (initialData.description || initialData.description_text) {
          setDescription(
            initialData.description || initialData.description_text
          );
        }
        // fuel station naming variants
        if (
          initialData.fuel_station ||
          initialData.fuelStation ||
          initialData.expense_location
        ) {
          setExpenseLocation(
            initialData.fuel_station ||
              initialData.fuelStation ||
              initialData.expense_location
          );
        }
        // date handling (iso/string/timestamp)
        if (initialData.date) {
          try {
            setDate(new Date(initialData.date).toISOString().split("T")[0]);
          } catch {
            // Ignore errors
          }
        } else if (initialData.created_at) {
          try {
            setDate(
              new Date(initialData.created_at).toISOString().split("T")[0]
            );
          } catch {
            // Ignore errors
          }
        }
        // account number, bank name, account owner name
        if (initialData.account_number || initialData.accountNumber) {
          setAccountNumber(
            initialData.account_number || initialData.accountNumber
          );
        }
        if (initialData.bank_name || initialData.bankName) {
          setBankName(initialData.bank_name || initialData.bankName);
        }
        if (
          initialData.account_owner_name ||
          initialData.accountOwnerName ||
          initialData.account_owner
        ) {
          setAccountOwnerName(
            initialData.account_owner_name ||
              initialData.accountOwnerName ||
              initialData.account_owner
          );
        }
      }

      // Fetch wallet info untuk Employee dan Driver
      if (userRole === "Employee" || userRole === "Driver") {
        fetchWalletInfo();
      }
    }

    // Cleanup function
    return () => {
      // No cleanup needed
    };
  }, [isOpen, initialData, userRole]);

  const fetchWalletInfo = async () => {
    try {
      setWalletLoading(true);
      setWalletError(null);
      const response = await fetch(apiUrl("/wallet"), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Gagal mengambil saldo kas perusahaan");
      }
      const result = await response.json();
      if (result.success) {
        const advanceBalance = Number(result.data?.advanceBalance ?? 0);
        console.log("Wallet Info fetched:", {
          balance: result.data?.balance,
          advanceBalance: result.data?.advanceBalance,
          parsedAdvanceBalance: advanceBalance,
        });
        setWalletInfo({
          balance: Number(result.data?.balance ?? 0),
          advanceBalance: advanceBalance,
          allowOverdraft: !!result.data?.allowOverdraft,
          overdraftLimit: Number(result.data?.overdraftLimit ?? 0),
          transactions: result.data?.transactions || [],
        });
      } else {
        throw new Error(
          result.message || "Gagal mengambil saldo kas perusahaan"
        );
      }
    } catch (error) {
      console.error("fetchWalletInfo error:", error);
      setWalletError(error.message);
    } finally {
      setWalletLoading(false);
    }
  };

  const handleReceiptUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setIsCompressingReceipt(true);

    try {
      // Validasi semua file terlebih dahulu
      for (const file of files) {
        const validation = validateImage(file);
        if (!validation.valid) {
          alert(validation.error);
          setIsCompressingReceipt(false);
          e.target.value = ''; // Reset input
          return;
        }
      }

      // Kompresi semua foto secara paralel
      const compressedPhotos = await Promise.all(
        files.map(async (file) => {
          const compressedFile = await compressImage(file);
          return {
            file: compressedFile,
            preview: URL.createObjectURL(compressedFile),
            id: Date.now() + Math.random(),
          };
        })
      );

      setReceiptPhotos((prev) => [...prev, ...compressedPhotos]);
    } catch (error) {
      console.error('Error compressing receipt photos:', error);
      alert('Gagal mengompresi foto. Silakan coba lagi.');
      e.target.value = ''; // Reset input
    } finally {
      setIsCompressingReceipt(false);
    }
  };

  const handleExpenseUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setIsCompressingFuel(true);

    try {
      // Validasi semua file terlebih dahulu
      for (const file of files) {
        const validation = validateImage(file);
        if (!validation.valid) {
          alert(validation.error);
          setIsCompressingFuel(false);
          e.target.value = ''; // Reset input
          return;
        }
      }

      // Kompresi semua foto secara paralel
      const compressedPhotos = await Promise.all(
        files.map(async (file) => {
          const compressedFile = await compressImage(file);
          return {
            file: compressedFile,
            preview: URL.createObjectURL(compressedFile),
            id: Date.now() + Math.random(),
          };
        })
      );

      setFuelPhotos((prev) => [...prev, ...compressedPhotos]);
    } catch (error) {
      console.error('Error compressing fuel photos:', error);
      alert('Gagal mengompresi foto. Silakan coba lagi.');
      e.target.value = ''; // Reset input
    } finally {
      setIsCompressingFuel(false);
    }
  };

  const removeReceiptPhoto = (id) => {
    setReceiptPhotos((prev) => {
      const photo = prev.find((p) => p.id === id);
      if (photo) {
        URL.revokeObjectURL(photo.preview);
      }
      return prev.filter((p) => p.id !== id);
    });
  };

  const removeExpensePhoto = (id) => {
    setFuelPhotos((prev) => {
      const photo = prev.find((p) => p.id === id);
      if (photo) {
        URL.revokeObjectURL(photo.preview);
      }
      return prev.filter((p) => p.id !== id);
    });
  };

  const hasReceiptPhotos = receiptPhotos.length > 0;
  const hasFuelPhotos = fuelPhotos.length > 0;
  // Check if amount is valid (after removing formatting)
  const amountValue = String(amount || "").replace(/[^\d]/g, "");
  const hasAmount = amountValue.trim() !== "" && parseInt(amountValue, 10) > 0;
  const hasDescription = description.trim() !== "";
  const hasFuelStation = expenseLocation.trim() !== "";
  const isPersonalFunding =
    (sourceType || "").toLowerCase() === "personal" ||
    (sourceType || "").toLowerCase() === "dana pribadi";
  const hasAccountNumber = isPersonalFunding && accountNumber.trim() !== "";
  const hasBankName = isPersonalFunding && bankName.trim() !== "";
  const hasAccountOwnerName = isPersonalFunding && accountOwnerName.trim() !== "";
  const hasBankAccountInfo = hasAccountNumber && hasBankName && hasAccountOwnerName;

  const amountNumeric = amountValue ? parseInt(amountValue, 10) : 0;

  const isSourceValid = useMemo(() => {
    // Validasi untuk Employee dan Driver
    if (userRole !== "Employee" && userRole !== "Driver") return true;
    if (sourceType === "personal") return true;
    if (sourceType === "company_wallet" || sourceType === "advance") {
      if (walletLoading) return false;
      if (walletError || !walletInfo) return false;

      if (sourceType === "company_wallet") {
        const balance = Number(walletInfo.balance ?? 0);
        if (walletInfo.allowOverdraft) {
          const limit = Number(walletInfo.overdraftLimit ?? 0);
          return balance - amountNumeric >= -limit;
        }
        return balance >= amountNumeric;
      } else if (sourceType === "advance") {
        const advanceBalance = Number(walletInfo.advanceBalance ?? 0);
        return advanceBalance >= amountNumeric;
      }

      return true;
    }
    return true;
  }, [
    userRole,
    sourceType,
    walletLoading,
    walletError,
    walletInfo,
    amountNumeric,
  ]);

  const canSubmit =
    hasReceiptPhotos &&
    hasFuelPhotos &&
    hasAmount &&
    hasDescription &&
    hasFuelStation &&
    isSourceValid;

  const handleSubmit = async () => {
    if (!canSubmit) {
      alert("Mohon isi semua field yang wajib diisi");
      return;
    }

    // Validate amount is numeric after removing thousands separators AND commas
    // IMPORTANT: In Indonesian format, dot (.) is thousands separator, NOT decimal separator
    // So "50.000" means 50000, not 50.000
    // Remove all dots (thousands separator) and commas before parsing
    console.log("🔍 Amount normalization (Frontend) - START:");
    console.log(
      "  - Original amount state:",
      amount,
      "(type:",
      typeof amount,
      ")"
    );
    console.log("  - Original amount (stringified):", JSON.stringify(amount));

    // CRITICAL: Always normalize from the raw state value, not from formatted display
    // Convert to string first, then remove ALL non-digit characters
    let amountValue = String(amount || "").trim();

    // Remove ALL non-digit characters (dots, commas, spaces, etc.)
    // This handles cases like "50.000", "50,000", "50 000", etc.
    let normalizedAmount = amountValue.replace(/[^\d]/g, "");

    console.log("🔍 Amount normalization (Frontend) - STEPS:");
    console.log("  - Step 1 - Original value:", amountValue);
    console.log(
      "  - Step 2 - After removing all non-digits:",
      normalizedAmount
    );

    // Validate that we have a valid number string
    if (!normalizedAmount || normalizedAmount === "") {
      console.log("❌ Validation failed: Empty amount after normalization");
      alert("Jumlah pengeluaran harus diisi!");
      return;
    }

    // Final validation: ensure it's a valid number string (only digits)
    if (!/^\d+$/.test(normalizedAmount)) {
      console.log(
        "❌ Validation failed: Invalid number format after normalization"
      );
      console.log("  - normalizedAmount:", normalizedAmount);
      alert("Format jumlah pengeluaran tidak valid!");
      return;
    }

    // Parse as integer to validate it's a valid number
    const parsedAmount = parseInt(normalizedAmount, 10);

    console.log("🔍 Amount normalization (Frontend) - RESULT:");
    console.log(
      "  - Original amount state:",
      amount,
      "(type:",
      typeof amount,
      ")"
    );
    console.log(
      "  - Normalized string:",
      normalizedAmount,
      "(type:",
      typeof normalizedAmount,
      ")"
    );
    console.log(
      "  - Parsed integer:",
      parsedAmount,
      "(type:",
      typeof parsedAmount,
      ")"
    );
    console.log('  - Expected: If input was "50.000", should be 50000');
    console.log(
      "  - Actual result:",
      parsedAmount === 50000 ? "✅ CORRECT" : "❌ INCORRECT"
    );

    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      console.log("❌ Validation failed: Invalid parsed amount");
      console.log("  - parsedAmount:", parsedAmount);
      alert(
        "Jumlah pengeluaran harus berupa angka yang valid dan lebih dari 0!"
      );
      return;
    }

    // CRITICAL: Send the cleaned numeric string directly to backend
    // This ensures "50.000" -> "50000" is sent, not "50" or "50.000"
    // Use normalizedAmount (already cleaned, no dots or commas)
    const normalizedAmountString = normalizedAmount;

    console.log("🔍 Amount being sent to backend:");
    console.log("  - normalizedAmountString:", normalizedAmountString);
    console.log("  - Type:", typeof normalizedAmountString);
    console.log('  - Should be "50000" for input "50.000"');
    console.log(
      "  - Final validation:",
      /^\d+$/.test(normalizedAmountString) ? "✅ VALID" : "❌ INVALID"
    );

    // Validate required fields before submit
    if (!currentTrip?.uuid) {
      alert(
        "Data perjalanan tidak ditemukan. Silakan refresh halaman dan coba lagi."
      );
      return;
    }

    if (!user?.uuid) {
      alert("Data pengguna tidak ditemukan. Silakan login ulang.");
      return;
    }

    if (!date) {
      alert("Tanggal pengeluaran harus diisi.");
      return;
    }

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("tripId", currentTrip.uuid);
      // If resubmit from rejected, include reimburseId so backend updates instead of creating new
      if (initialData?.reimburse_id) {
        formData.append("reimburseId", initialData.reimburse_id);
      }
      // CRITICAL: Always append amount as string to prevent any automatic number conversion
      // Use the normalized numeric amount (as string, no formatting)
      // Explicitly convert to string to ensure FormData sends it as string, not number
      formData.append("amount", String(normalizedAmountString));
      // Add required fields: date, description, fuelStation
      formData.append("date", date);
      formData.append("description", description);
      formData.append("fuelStation", expenseLocation);
      // Add bank account information only for personal funding
      if (isPersonalFunding) {
      formData.append("accountNumber", accountNumber);
      formData.append("bankName", bankName);
      formData.append("accountOwnerName", accountOwnerName);
      }

      console.log(
        "ReimbursePopup - Amount being sent:",
        normalizedAmountString
      );
      console.log(
        "ReimbursePopup - Amount type:",
        typeof normalizedAmountString
      );
      console.log("ReimbursePopup - Original amount:", amount);
      console.log("ReimbursePopup - Parsed amount:", parsedAmount);
      console.log("ReimbursePopup - Date:", date);
      console.log("ReimbursePopup - Description:", description);
      console.log("ReimbursePopup - FuelStation:", expenseLocation);
      console.log("ReimbursePopup - TripId:", currentTrip.uuid);
      console.log("ReimbursePopup - UserId:", user.uuid);

      // Determine endpoint based on role
      const apiEndpoint =
        endpoint ||
        (userRole === "Employee"
          ? apiUrl("/employee/reimburse")
          : apiUrl("/driver/reimburse"));

      // Append userId/driverId dan sourceType untuk Employee dan Driver
      if (userRole === "Employee") {
        formData.append("userId", user?.uuid || "");
        formData.append("sourceType", sourceType);
        console.log(
          "🔍 Employee Reimburse - Amount being sent:",
          normalizedAmountString
        );
        console.log(
          "🔍 Employee Reimburse - Amount type:",
          typeof normalizedAmountString
        );
        console.log("🔍 Employee Reimburse - Original amount state:", amount);
        console.log("🔍 Employee Reimburse - Source:", sourceType);
      } else if (userRole === "Driver") {
        formData.append("driverId", user?.uuid || "");
        formData.append("sourceType", sourceType); // ✅ BISA PILIH SEMUA
        console.log(
          "🔍 Driver Reimburse - Amount being sent:",
          normalizedAmountString
        );
        console.log(
          "🔍 Driver Reimburse - Amount type:",
          typeof normalizedAmountString
        );
        console.log("🔍 Driver Reimburse - Original amount state:", amount);
        console.log("🔍 Driver Reimburse - Source:", sourceType);
      } else {
        // Fallback untuk role lain
        formData.append("driverId", user?.uuid || "");
        formData.append("sourceType", "personal");
      }

      // Debug: Log all FormData entries
      console.log("🔍 FormData entries:");
      for (let [key, value] of formData.entries()) {
        if (key === "amount") {
          console.log(`  - ${key}:`, value, "(type:", typeof value, ")");
        } else {
          console.log(`  - ${key}:`, value);
        }
      }

      // Add receipt photos
      receiptPhotos.forEach((photo) => {
        formData.append("receiptPhotos", photo.file);
      });

      // Add fuel photos
      fuelPhotos.forEach((photo) => {
        formData.append("fuelPhotos", photo.file);
      });

      console.log("Submitting reimburse with formData:", formData);
      console.log("Using endpoint:", apiEndpoint);

      const response = await fetch(apiEndpoint, {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      console.log("Response status:", response.status);
      console.log("Response headers:", response.headers);

      if (response.ok) {
        const result = await response.json();
        console.log("Reimburse submitted successfully:", result);

        // Sembunyikan modal utama
        setHideMainModal(true);

        // Set success message dan tampilkan ConfirmModal
        setSuccessMessage(
          "Pengajuan reimburse berhasil dikirim! Bukti pengeluaran telah dikirim ke Finance untuk review."
        );
        setShowSuccessModal(true);

        // Don't call onConfirm here - wait for user to click "Oke" in ConfirmModal
      } else {
        const errorText = await response.text();
        console.error("Server error response:", errorText);

        let errorMessage = "Terjadi kesalahan";
        try {
          const errorData = JSON.parse(errorText);
          errorMessage = errorData.message || errorData.msg || errorMessage;
        } catch (e) {
          console.error("Failed to parse error response:", e);
        }

        alert(`Gagal mengirim reimburse: ${errorMessage}`);
      }
    } catch (error) {
      console.error("Error submitting reimburse:", error);
      alert("Gagal mengirim reimburse: Terjadi kesalahan saat mengirim data");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    // Clean up object URLs
    receiptPhotos.forEach((photo) => URL.revokeObjectURL(photo.preview));
    fuelPhotos.forEach((photo) => URL.revokeObjectURL(photo.preview));

    // Reset state
    setReceiptPhotos([]);
    setFuelPhotos([]);
    setAmount("");
    setDescription("");
    setExpenseLocation("");
    setDate(new Date().toISOString().split("T")[0]);
    setHideMainModal(false);
    setSourceType("personal");
    setAccountNumber("");
    setBankName("");
    setAccountOwnerName("");

    onClose();
  };

  const handleSuccessModalClose = () => {
    // Clean up object URLs
    receiptPhotos.forEach((photo) => URL.revokeObjectURL(photo.preview));
    fuelPhotos.forEach((photo) => URL.revokeObjectURL(photo.preview));

    // Reset state
    setReceiptPhotos([]);
    setFuelPhotos([]);
    setAmount("");
    setDescription("");
    setExpenseLocation("");
    setDate(new Date().toISOString().split("T")[0]);
    setHideMainModal(false);
    setSourceType("personal");
    setAccountNumber("");
    setBankName("");
    setAccountOwnerName("");

    // Close success modal only
    setShowSuccessModal(false);
  };

  // Always render to ensure hooks are always called in the same order
  // Use conditional rendering in JSX instead of early return
  return (
    <>
      {isOpen && !hideMainModal && (
        <div
          className="fixed inset-0 flex items-center justify-center z-50 p-4"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.1)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleClose();
            }
          }}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-100"
            onClick={(e) => e.stopPropagation()}
            data-lpignore="true"
            data-form-type="other"
            data-autofill-ignore="true"
            data-autofill="off"
            data-1p-ignore="true"
          >
            <div className="p-4">
              {/* Header */}
              <div className="flex justify-between items-center mb-3">
                <h2 className="text-lg font-semibold text-gray-800">
                  Pengajuan Reimburse
                </h2>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleClose();
                  }}
                  className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-gray-100 cursor-pointer"
                >
                  <FaTimes className="w-4 h-4" />
                </button>
              </div>

              {/* Trip Info */}
              {currentTrip && (
                <div className="bg-blue-50 rounded-lg p-3 mb-3">
                  <h3 className="text-sm font-semibold text-blue-800 mb-2">
                    Informasi Perjalanan
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="font-medium text-gray-700">
                        Peminjam:
                      </span>
                      <span className="ml-1 text-gray-600">
                        {currentTrip.user?.name || "-"}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-gray-700">Mobil:</span>
                      <span className="ml-1 text-gray-600">
                        {currentTrip.mobil?.nama || "-"} -{" "}
                        {currentTrip.mobil?.no_polisi || "-"}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-gray-700">Tujuan:</span>
                      <span className="ml-1 text-gray-600">
                        {currentTrip.purpose || currentTrip.destination || "-"}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-gray-700">
                        Tanggal:
                      </span>
                      <span className="ml-1 text-gray-600">
                        {currentTrip.borrowed_at_plan
                          ? new Date(
                              currentTrip.borrowed_at_plan
                            ).toLocaleDateString("id-ID")
                          : "-"}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Form Reimburse */}
              <div className="space-y-3">
                {(userRole === "Employee" || userRole === "Driver") && (
                  <div className="border border-[#E5E7EB] rounded-lg p-3 bg-[#F9FAFB]">
                    <h3 className="text-sm font-semibold text-gray-800 mb-2 flex items-center">
                      <FaWallet className="mr-2 text-[#39AD1F]" />
                      Sumber Dana Reimburse
                    </h3>
                    <div className="space-y-2 text-xs">
                      <label className="flex items-start space-x-2 cursor-pointer">
                        <input
                          type="radio"
                          name="sourceType"
                          value="personal"
                          checked={sourceType === "personal"}
                          onChange={() => setSourceType("personal")}
                          className="mt-0.5 cursor-pointer"
                        />
                        <div>
                          <p className="font-medium text-gray-700">
                            Uang Pribadi
                          </p>
                          <p className="text-gray-500">
                            Pengeluaran ditanggung pribadi dan direimburse
                            seperti biasa.
                          </p>
                        </div>
                      </label>

                      <label className="flex items-start space-x-2 cursor-pointer">
                        <input
                          type="radio"
                          name="sourceType"
                          value="company_wallet"
                          checked={sourceType === "company_wallet"}
                          onChange={() => setSourceType("company_wallet")}
                          className="mt-0.5 cursor-pointer"
                        />
                        <div className="flex-1">
                          <p className="font-medium text-gray-700 flex items-center">
                            Kas Perusahaan
                            {walletLoading && (
                              <span className="ml-2 text-xs text-gray-400">
                                Memuat...
                              </span>
                            )}
                            {walletError && (
                              <span className="ml-2 text-xs text-red-500">
                                Gagal memuat saldo
                              </span>
                            )}
                          </p>
                          <p className="text-gray-500">
                            Pengeluaran dipotong langsung dari saldo kas
                            perusahaan Anda.
                          </p>
                          {walletInfo && (
                            <div className="mt-1 p-2 bg-white border border-[#E5E7EB] rounded flex items-center justify-between">
                              <div>
                                <p className="text-gray-600">Saldo Tersedia</p>
                                <p className="text-sm font-semibold text-[#1B5E20]">
                                  Rp{" "}
                                  {walletInfo.balance.toLocaleString("id-ID")}
                                </p>
                              </div>
                              <div className="text-right text-xs text-gray-500">
                                {walletInfo.allowOverdraft
                                  ? `Limit overdraft: Rp ${walletInfo.overdraftLimit.toLocaleString(
                                      "id-ID"
                                    )}`
                                  : "Tidak boleh minus"}
                              </div>
                            </div>
                          )}
                          {sourceType === "company_wallet" &&
                            !isSourceValid && (
                              <p className="mt-1 text-xs text-red-500 flex items-center">
                                <FaInfoCircle className="mr-1" /> Saldo tidak
                                mencukupi untuk jumlah pengeluaran ini.
                              </p>
                            )}
                        </div>
                      </label>

                      <label className="flex items-start space-x-2 cursor-pointer">
                        <input
                          type="radio"
                          name="sourceType"
                          value="advance"
                          checked={sourceType === "advance"}
                          onChange={() => setSourceType("advance")}
                          className="mt-0.5 cursor-pointer"
                        />
                        <div className="flex-1">
                          <p className="font-medium text-gray-700 flex items-center">
                            Dana Advance
                            {walletLoading && (
                              <span className="ml-2 text-xs text-gray-400">
                                Memuat...
                              </span>
                            )}
                            {walletError && (
                              <span className="ml-2 text-xs text-red-500">
                                Gagal memuat saldo
                              </span>
                            )}
                          </p>
                          <p className="text-gray-500">
                            Gunakan dana advance yang sudah disetujui Finance
                            sebelumnya.
                          </p>
                          {walletInfo && (
                            <div className="mt-1 p-2 bg-white border border-[#E5E7EB] rounded flex items-center justify-between">
                              <div>
                                <p className="text-gray-600">
                                  Saldo Advance Tersedia
                                </p>
                                <p className="text-sm font-semibold text-[#1B5E20]">
                                  Rp{" "}
                                  {(
                                    walletInfo.advanceBalance || 0
                                  ).toLocaleString("id-ID")}
                                </p>
                              </div>
                            </div>
                          )}
                          {sourceType === "advance" && !isSourceValid && (
                            <p className="mt-1 text-xs text-red-500 flex items-center">
                              <FaInfoCircle className="mr-1" /> Saldo advance
                              tidak mencukupi untuk jumlah pengeluaran ini.
                            </p>
                          )}
                        </div>
                      </label>
                    </div>
                  </div>
                )}
                {/* Tanggal Pengisian */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Tanggal Pengeluaran
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    autoComplete="off"
                    className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer text-xs"
                  />
                </div>

                {/* Nama SPBU */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Lokasi Pengeluaran
                  </label>
                  <input
                    type="text"
                    value={expenseLocation}
                    onChange={(e) => setExpenseLocation(e.target.value)}
                    placeholder="Contoh: SPBU Pertamina, Rest Area, Tol, Parkir, dll"
                    autoComplete="off"
                    className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                {/* Jumlah Pengeluaran */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Jumlah Pengeluaran (Rp)
                  </label>
                  <input
                    type="text"
                    value={amount}
                    onChange={(e) => {
                      const value = e.target.value.replace(/[^\d]/g, "");
                      const formatted = value.replace(
                        /\B(?=(\d{3})+(?!\d))/g,
                        "."
                      );
                      setAmount(formatted);
                    }}
                    placeholder="Contoh: 50.000"
                    autoComplete="off"
                    className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  />
                </div>

                {/* Keterangan */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Keterangan
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Contoh: Bensin, Tol, Parkir, Makan, dll..."
                    autoComplete="off"
                    className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                    rows="2"
                  />
                </div>

                {/* Informasi Rekening - Display untuk rejected reimburse */}
                {initialData?.reimburse_id &&
                  isPersonalFunding &&
                  (accountNumber || bankName || accountOwnerName) && (
                  <div className="border border-[#E5E7EB] rounded-lg p-3 bg-blue-50 mb-3">
                    <h3 className="text-sm font-semibold text-gray-800 mb-3 flex items-center">
                      <FaMoneyBillWave className="mr-2 text-[#39AD1F]" />
                      Informasi Rekening (Data Sebelumnya)
                    </h3>
                    <div className="space-y-2">
                      {accountNumber && (
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Nomor Rekening
                          </label>
                          <p className="text-sm text-gray-800 font-medium">
                            {accountNumber}
                          </p>
                        </div>
                      )}
                      {bankName && (
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Nama Bank
                          </label>
                          <p className="text-sm text-gray-800 font-medium">
                            {bankName}
                          </p>
                        </div>
                      )}
                      {accountOwnerName && (
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Nama Pemilik Rekening
                          </label>
                          <p className="text-sm text-gray-800 font-medium">
                            {accountOwnerName}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Informasi Rekening - Form Input (hanya Dana Pribadi) */}
                {isPersonalFunding && (
                <div className="border border-[#E5E7EB] rounded-lg p-3 bg-[#F9FAFB]">
                  <h3 className="text-sm font-semibold text-gray-800 mb-3 flex items-center">
                    <FaMoneyBillWave className="mr-2 text-[#39AD1F]" />
                    Informasi Rekening
                  </h3>
                  <div className="space-y-3">
                    {/* Nomor Rekening */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Nomor Rekening
                      </label>
                      <input
                        type="text"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="Contoh: 1234567890"
                        autoComplete="off"
                        className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                      />
                    </div>

                    {/* Nama Bank */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Nama Bank
                      </label>
                      <input
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="Contoh: Bank Mandiri, BCA, BRI, dll"
                        className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                      />
                    </div>

                    {/* Nama Pemilik Rekening */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Nama Pemilik Rekening
                      </label>
                      <input
                        type="text"
                        value={accountOwnerName}
                        onChange={(e) => setAccountOwnerName(e.target.value)}
                        placeholder="Contoh: John Doe"
                        autoComplete="off"
                        className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                      />
                    </div>
                  </div>
                </div>
                )}
              </div>

              {/* Upload Bukti Nota */}
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-gray-800 mb-2 flex items-center">
                  <FaReceipt className="mr-2 text-green-600 w-3 h-3" />
                  Bukti Nota Pengeluaran
                </h3>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-3 text-center hover:border-gray-400 transition-colors">
                    <input
                      type="file"
                      id="receipt-upload"
                      multiple
                      accept="image/*"
                      onChange={handleReceiptUpload}
                      className="hidden"
                      disabled={isCompressingReceipt}
                    />
                  <label
                    htmlFor="receipt-upload"
                    className={`cursor-pointer flex flex-col items-center ${isCompressingReceipt ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <FaUpload className="w-6 h-6 text-gray-400 mb-1" />
                    <span className="text-xs text-gray-600">
                      {isCompressingReceipt ? 'Mengompresi foto...' : 'Upload Bukti Nota Pengeluaran'}
                    </span>
                    <span className="text-xs text-gray-400">
                      (Minimal 1 foto, Max 2MB setelah kompresi)
                    </span>
                    {receiptPhotos.length > 0 && (
                      <div className="mt-2 text-xs text-blue-600">
                        {receiptPhotos.length} foto terupload
                      </div>
                    )}
                  </label>
                </div>

                {receiptPhotos.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {receiptPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        className="flex items-center justify-between bg-gray-50 p-2 rounded text-xs"
                      >
                        <span className="text-gray-700 truncate">
                          {photo.file.name}
                        </span>
                        <button
                          onClick={() => removeReceiptPhoto(photo.id)}
                          className="text-red-500 hover:text-red-700 cursor-pointer ml-2"
                        >
                          <FaTrash className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Upload Bukti Foto Pengeluaran */}
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-gray-800 mb-2 flex items-center">
                  <FaCamera className="mr-2 text-blue-600 w-3 h-3" />
                  Bukti Foto Tempat
                </h3>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-3 text-center hover:border-gray-400 transition-colors">
                    <input
                      type="file"
                      id="fuel-upload"
                      multiple
                      accept="image/*"
                      onChange={handleExpenseUpload}
                      className="hidden"
                      disabled={isCompressingFuel}
                    />
                  <label
                    htmlFor="fuel-upload"
                    className={`cursor-pointer flex flex-col items-center ${isCompressingFuel ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <FaUpload className="w-6 h-6 text-gray-400 mb-1" />
                    <span className="text-xs text-gray-600">
                      {isCompressingFuel ? 'Mengompresi foto...' : 'Upload Foto Pengeluaran'}
                    </span>
                    <span className="text-xs text-gray-400">
                      (Opsional, Max 2MB setelah kompresi)
                    </span>
                    {fuelPhotos.length > 0 && (
                      <div className="mt-2 text-xs text-blue-600">
                        {fuelPhotos.length} foto terupload
                      </div>
                    )}
                  </label>
                </div>

                {fuelPhotos.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {fuelPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        className="flex items-center justify-between bg-gray-50 p-2 rounded text-xs"
                      >
                        <span className="text-gray-700 truncate">
                          {photo.file.name}
                        </span>
                        <button
                          onClick={() => removeExpensePhoto(photo.id)}
                          className="text-red-500 hover:text-red-700 cursor-pointer ml-2"
                        >
                          <FaTrash className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Status Check */}
              <div className="mb-3 p-2 bg-gray-50 rounded-lg">
                <h4 className="text-xs font-semibold text-gray-800 mb-2">
                  Status Pengajuan:
                </h4>
                <div className="space-y-1">
                  <div
                    className={`flex items-center text-xs ${
                      hasAmount ? "text-green-600" : "text-gray-500"
                    }`}
                  >
                    <FaCheck className="mr-2 w-3 h-3" />
                    <span>
                      Jumlah pengeluaran telah diisi (Rp {amount || "0"})
                    </span>
                  </div>
                  <div
                    className={`flex items-center text-xs ${
                      hasFuelStation ? "text-green-600" : "text-gray-500"
                    }`}
                  >
                    <FaCheck className="mr-2 w-3 h-3" />
                    <span>Lokasi pengeluaran telah diisi</span>
                  </div>
                  <div
                    className={`flex items-center text-xs ${
                      hasDescription ? "text-green-600" : "text-gray-500"
                    }`}
                  >
                    <FaCheck className="mr-2 w-3 h-3" />
                    <span>Keterangan telah diisi</span>
                  </div>
                  <div
                    className={`flex items-center text-xs ${
                      hasBankAccountInfo ? "text-green-600" : "text-gray-500"
                    }`}
                  >
                    <FaCheck className="mr-2 w-3 h-3" />
                    <span>Informasi Rekening telah diisi</span>
                  </div>
                  <div
                    className={`flex items-center text-xs ${
                      hasReceiptPhotos ? "text-green-600" : "text-gray-500"
                    }`}
                  >
                    <FaCheck className="mr-2 w-3 h-3" />
                    <span>
                      Bukti nota telah diupload ({receiptPhotos.length})
                    </span>
                  </div>
                  <div
                    className={`flex items-center text-xs ${
                      hasFuelPhotos ? "text-green-600" : "text-gray-500"
                    }`}
                  >
                    <FaCheck className="mr-2 w-3 h-3" />
                    <span>
                      Bukti foto pengeluaran telah diupload ({fuelPhotos.length}
                      )
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end space-x-2">
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleClose();
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 cursor-pointer text-xs font-medium transition-colors"
                >
                  Batal
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={!canSubmit || isSubmitting}
                  className={`px-4 py-2 rounded-lg text-white font-semibold cursor-pointer text-xs transition-colors ${
                    canSubmit && !isSubmitting
                      ? "bg-green-600 hover:bg-green-700"
                      : "bg-gray-400 cursor-not-allowed"
                  }`}
                >
                  {isSubmitting ? "Mengirim..." : "Kirim Pengajuan Reimburse"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Success Modal */}
      <ConfirmModal
        isOpen={showSuccessModal}
        onClose={handleSuccessModalClose}
        onConfirm={() => {
          // Panggil onConfirm setelah user klik "Oke"
          // CRITICAL: Normalize amount before passing to onConfirm
          // Remove all non-digit characters to ensure correct value
          const normalizedAmountForCallback = String(amount || "").replace(
            /[^\d]/g,
            ""
          );
          const parsedAmountForCallback = normalizedAmountForCallback
            ? parseInt(normalizedAmountForCallback, 10)
            : 0;

          const reimburseData = {
            receiptPhotos: receiptPhotos.map((p) => p.file),
            fuelPhotos: fuelPhotos.map((p) => p.file),
            amount: parsedAmountForCallback, // Use normalized amount, not parseFloat(amount)
            description,
            fuelStation: expenseLocation,
            date,
            tripId: currentTrip?.uuid,
            notificationUuid: initialData?.notificationUuid, // Pass notification UUID for dismissal
            messageUuid: initialData?.messageUuid,
            reimburseId: initialData?.reimburse_id,
            accountNumber,
            bankName,
            accountOwnerName,
          };
          onConfirm(reimburseData, initialData?.notificationUuid);

          // Close success modal and main modal
          setShowSuccessModal(false);
          onClose();
        }}
        title="Berhasil"
        message={successMessage}
        type="success"
        action="success"
        confirmText="Oke"
        showIcon={true}
      />
    </>
  );
};

export default ReimbursePopup;
