// components/common/MethodSelect.jsx
"use client";
import { useT } from "@/context/TranslationContext";
import { Icon } from "@iconify/react";
import { useEffect, useRef, useState } from "react";

const MethodSelect = ({
  options = [],
  selectedOption,
  onSelectOption,
  className = "",
  onAddNew,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const t = useT();

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggle = () => setIsOpen(!isOpen);

  const handleSelect = (option) => {
    onSelectOption(option.value); // send only value
    setIsOpen(false);
  };

  // Filter out selected option from dropdown list
  const dropdownOptions = options;

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      {/* Trigger */}
      <div
        onClick={handleToggle}
        className="bg-white rounded-[10px] p-3 border border-user-border cursor-pointer hover:border-user-primary transition-colors duration-200"
      >
        <div className="flex justify-between items-center gap-2">
          <div className="w-full">
            <p className="text-user-text text-[14px] font-semibold">
              {options.find((opt) => opt.value === selectedOption)?.name ||
                t("p2p.selectMethod")}
            </p>
          </div>
          <div className="rtl:pr-2 ltr:pl-2 flex-shrink-0">
            <Icon
              icon="lucide:chevron-down"
              width="20"
              height="20"
              className={`text-user-paragraph transition-transform duration-300 ${
                isOpen ? "rotate-180" : ""
              }`}
            />
          </div>
        </div>
      </div>

      {/* Dropdown */}
      <div
        className={`absolute origin-top left-0 top-[calc(100%+0px)] w-full z-40 transition-all duration-300 ${
          isOpen
            ? "opacity-100 scale-y-100 pointer-events-auto"
            : "opacity-0 scale-y-0 pointer-events-none"
        }`}
      >
        <div className="bg-white rounded-[10px] p-3 border border-user-border shadow-lg space-y-0">
          {dropdownOptions.length > 0 ? (
            dropdownOptions.map((option, index) => (
              <div
                key={index}
                onClick={() => handleSelect(option)}
                className={`flex justify-between items-center w-full cursor-pointer px-2 py-2.5 rounded-[8px] transition-colors duration-200 ${selectedOption?.value === option.value ? "bg-user-primary/10 text-user-primary" : "hover:bg-[rgba(116,69,255,0.04)]"}`}
              >
                <p className="text-[14px] font-semibold">{option.name}</p>
              </div>
            ))
          ) : (
            <div className="px-2 py-2 text-[14px] text-user-paragraph text-center">
              No other methods available
            </div>
          )}
          {/* <div className="mt-3">
            <button
              className="group primary-button w-full primary-button-md"
              onClick={onAddNew}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {t("p2p.addNewMethod")}
              </span>
            </button>
          </div> */}
        </div>
      </div>
    </div>
  );
};

export default MethodSelect;
