import React, { useEffect, useMemo, useRef, useState } from 'react'

const ResponsiveSelect = ({
  options = [], // [{ value, label }]
  value,
  onChange,
  placeholder = 'Pilih...',
  disabled = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  const selected = useMemo(() => options.find(o => o.value === value) || null, [options, value])

  const filtered = useMemo(() => options, [options])

  useEffect(() => {
    const onClick = (e) => {
      if (!containerRef.current) return
      if (!containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {}, [open])

  const handleSelect = (opt) => {
    if (disabled) return
    onChange && onChange(opt.value)
    setOpen(false)
    // no-op
  }

  return (
    <div ref={containerRef} className={`relative ${disabled ? 'opacity-60' : ''} ${className}`}>
      {/* Trigger */}
      <button
        type="button"
        className={`w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-left focus:outline-none focus:ring-2 focus:ring-[#39AD1F] focus:border-transparent ${disabled ? 'cursor-not-allowed bg-gray-100' : 'cursor-pointer'}`}
        onClick={() => !disabled && setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="block truncate text-gray-800">
          {selected ? selected.label : <span className="text-gray-400">{placeholder}</span>}
        </span>
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 w-full max-h-64 overflow-auto rounded-md border border-gray-200 bg-white shadow-lg">
          <ul role="listbox" className="py-1">
            {filtered.length === 0 && (
              <li className="px-3 py-2 text-sm text-gray-500">Tidak ada data</li>
            )}
            {filtered.map((opt) => (
              <li
                key={String(opt.value)}
                role="option"
                aria-selected={selected ? opt.value === selected.value : false}
                onClick={() => handleSelect(opt)}
                className={`px-3 py-2 text-sm leading-5 break-words whitespace-normal hover:bg-[#EAF2FE] cursor-pointer ${selected && opt.value === selected.value ? 'bg-[#EAF2FE] text-[#2d8518] font-semibold' : 'text-gray-800'}`}
              >
                {opt.label}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export default ResponsiveSelect


