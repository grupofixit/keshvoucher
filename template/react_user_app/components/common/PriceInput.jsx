"use client";
import { Icon } from "@iconify/react";

const PriceInput = ({
  value,
  onChange,
  priceType = "fixed",
  maxDecimals = 8,
  min = 0,
  className = "",
}) => {
  const FLOAT_STEP = 1 / Math.pow(10, maxDecimals);

  const formatFloating = (num) => {
    return parseFloat(num.toFixed(maxDecimals)).toString();
  };

  const handleIncrement = () => {
    let current = parseFloat(value) || 0;

    if (priceType === "fixed") {
      current += 1;
      onChange(String(Math.round(current)));
    } else {
      current += FLOAT_STEP;
      onChange(formatFloating(current));
    }
  };

  const handleDecrement = () => {
    let current = parseFloat(value) || 0;

    if (priceType === "fixed") {
      current = Math.max(min, current - 1);
      onChange(String(Math.round(current)));
    } else {
      current = Math.max(min, current - FLOAT_STEP);
      onChange(formatFloating(current));
    }
  };

  const handleChange = (e) => {
    const val = e.target.value;

    if (val === "") {
      onChange("");
      return;
    }

    if (priceType === "fixed") {
      // Allow only whole numbers for fixed price, while keeping user input as-is.
      if (!/^\d+$/.test(val)) return;
      onChange(val);
    } else {
      // Allow decimal typing (including trailing dot/zero), limited by maxDecimals.
      if (!/^\d*\.?\d*$/.test(val)) return;

      const [, decimals = ""] = val.split(".");
      if (decimals.length > maxDecimals) return;

      onChange(val);
    }
  };

  return (
    <div className={`relative ${className}`}>
      {/* Minus */}
      <button
        type="button"
        onClick={handleDecrement}
        className="absolute left-3 top-1/2 -translate-y-1/2"
      >
        <Icon icon="lucide:minus" width="20" />
      </button>

      {/* Input */}
      <input
        type="text"
        inputMode={priceType === "fixed" ? "numeric" : "decimal"}
        min={min}
        step={priceType === "fixed" ? "1" : "0.00000001"}
        value={value}
        onChange={handleChange}
        className="user-input text-center pl-10 pr-10 w-full"
      />

      {/* Plus */}
      <button
        type="button"
        onClick={handleIncrement}
        className="absolute right-3 top-1/2 -translate-y-1/2"
      >
        <Icon icon="lucide:plus" width="20" />
      </button>
    </div>
  );
};

export default PriceInput;
