"use client";
import { useT } from "@/context/TranslationContext";
import { Icon } from "@iconify/react";
import { useEffect, useRef, useState } from "react";

const SelectWithCheckbox = ({
  options = [],
  selectedItems = [],
  onSelectionChange,
  placeholder = "Select options",
  className = "",
  showSearch = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef(null);
  const t = useT();

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggle = () => {
    setIsOpen(!isOpen);
  };

  const handleCheckboxChange = (value) => {
    const isSelected = selectedItems.includes(value);
    let newSelectedItems;

    if (isSelected) {
      newSelectedItems = selectedItems.filter((item) => item !== value);
    } else {
      newSelectedItems = [...selectedItems, value];
    }

    onSelectionChange(newSelectedItems);
  };

  // Filter options based on search term
  const filteredOptions = options.filter((option) =>
    option.label.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  // Display text logic
  const getDisplayText = () => {
    if (selectedItems.length === 0) return placeholder;
    if (selectedItems.length === 1) {
      const found = options.find((o) => o.value === selectedItems[0]);
      return found?.label || placeholder;
    }
    return `${selectedItems.length} selected`;
  };

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <div
        onClick={handleToggle}
        className="flex items-center justify-between gap-2 h-[48px] border border-user-border rounded-[10px] px-[14px] min-w-[200px] sm:min-w-[236px] cursor-pointer transition-colors"
      >
        <p className="text-user-paragraph text-[14px] font-semibold">
          {getDisplayText()}
        </p>
        <Icon
          icon="lucide:chevron-down"
          width="20"
          height="20"
          className={`text-user-paragraph transition-transform duration-300 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </div>

      <div
        className={`absolute top-[100%] left-0 w-full bg-white z-50 transition-all duration-300 origin-top ${
          isOpen
            ? "opacity-100 scale-y-100 pointer-events-auto"
            : "opacity-0 scale-y-0 pointer-events-none"
        }`}
      >
        <div className="border border-user-border rounded-[10px] shadow-lg">
          {showSearch && (
            <div className="p-4">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-4 py-[10px] h-[40px] border border-user-input-border rounded-[10px] focus:outline-user-primary focus:bg-[rgba(116,69,255,0.04)] text-[14px] font-medium text-user-text"
                placeholder={t("p2p.search")}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          )}
          <div className="pb-2 max-h-[250px] overflow-y-auto">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((item) => (
                <label
                  key={item.value}
                  className="group flex items-center gap-3 px-4 py-2 cursor-pointer hover:bg-[rgba(116,69,255,0.04)]"
                >
                  <input
                    type="checkbox"
                    checked={selectedItems.includes(item.value)}
                    onChange={() => handleCheckboxChange(item.value)}
                    className="checkbox-colored w-4 h-4 cursor-pointer"
                  />

                  <span
                    className={`text-[14px] font-semibold ${
                      selectedItems.includes(item.value)
                        ? "text-user-primary"
                        : "text-user-text"
                    }`}
                  >
                    {item.label}
                  </span>
                </label>
              ))
            ) : (
              <div className="px-4 py-2 text-[14px] text-user-paragraph text-center">
                No results found
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SelectWithCheckbox;
