"use client";
import { useT } from "@/context/TranslationContext";
import { Icon } from "@iconify/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const CustomInputWithSelect = ({
  value,
  onChange,
  placeholder = "",
  options = [],
  selectedOption,
  onSelectOption,
  className = "",
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef(null);
  const t = useT();

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
        setSearchTerm("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggleDropdown = () => {
    setIsDropdownOpen(!isDropdownOpen);
  };

  const handleSelectOption = (option) => {
    onSelectOption(option);
    setIsDropdownOpen(false);
    setSearchTerm("");
  };

  // Filter options based on search term
  const filteredOptions = options.filter((option) =>
    option.name.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <input
        type="number"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="w-full px-4 py-[10px] h-[48px] border border-user-input-border rounded-[10px] focus:outline-user-primary focus:bg-[rgba(116,69,255,0.04)] text-[14px] font-medium text-user-text min-w-full sm:min-w-[330px] rtl:pl-[100px] ltr:pr-[100px]"
      />
      <div className="absolute top-[50%] translate-y-[-50%] rtl:left-[14px] ltr:right-[14px]">
        <div
          onClick={handleToggleDropdown}
          className="flex items-center justify-end gap-1 min-w-[50px] sm:min-w-[90px] rtl:border-r ltr:border-l border-[rgba(45,45,45,0.10)] cursor-pointer rtl:pr-3 ltr:pl-3"
        >
          <div className="flex items-center gap-1">
            {selectedOption?.icon ? (
              <Image
                src={selectedOption.icon}
                alt={selectedOption.name}
                width={20}
                height={20}
                unoptimized
                className="w-[16px] h-[16px] rounded-full"
              />
            ) : selectedOption?.symbol ? (
              <div className="w-[16px] h-[16px] rounded-full bg-user-primary text-white text-[10px] flex items-center justify-center font-bold">
                {selectedOption.symbol}
              </div>
            ) : null}
            <p className="text-[14px] text-user-paragraph font-bold">
              {selectedOption?.name || "Select"}
            </p>
          </div>
          <Icon
            icon="lucide:chevron-down"
            width="20"
            height="20"
            className={`text-user-paragraph transition-transform duration-300 ${
              isDropdownOpen ? "rotate-180" : ""
            }`}
          />
        </div>
      </div>

      {/* Dropdown */}
      <div
        className={`absolute origin-top left-0 top-[100%] translate-y-[0px] w-full z-50 transition-all duration-300 ${
          isDropdownOpen
            ? "opacity-100 scale-y-100 pointer-events-auto"
            : "opacity-0 scale-y-0 pointer-events-none"
        }`}
      >
        <div className="bg-white border border-user-input-border rounded-[10px] shadow-lg w-full">
          <div className="w-full p-4">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-[10px] h-[40px] border border-user-input-border rounded-[10px] focus:outline-user-primary focus:bg-[rgba(116,69,255,0.04)] text-[14px] font-medium text-user-text"
              placeholder={t("p2p.search")}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <div className="pb-4 max-h-[200px] overflow-y-auto">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option) => (
                <div
                  key={option.value}
                  onClick={() => handleSelectOption(option)}
                  className="flex items-center gap-3 px-4 py-2 group hover:bg-[rgba(116,69,255,0.04)] cursor-pointer"
                >
                  {option.icon ? (
                    <Image
                      src={option.icon}
                      alt={option.name}
                      width={20}
                      height={20}
                      unoptimized
                      className="w-[16px] h-[16px] rounded-full"
                    />
                  ) : option.symbol ? (
                    <div className="w-[16px] h-[16px] rounded-full bg-user-primary text-white text-[10px] flex items-center justify-center font-bold">
                      {option.symbol}
                    </div>
                  ) : null}
                  <p className="text-[14px] text-user-text font-bold group-hover:text-user-primary transition-all duration-300">
                    {option.name}
                  </p>
                </div>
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

export default CustomInputWithSelect;
