"use client";

import { useState } from "react";
import Flatpickr from "react-flatpickr";

const DateRangePicker = () => {
  const [dateRange, setDateRange] = useState([]);

  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-medium">Select Date Range</label>
      <Flatpickr
        className="border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        options={{
          mode: "range",
          dateFormat: "Y-m-d",
          closeOnSelect: false,
        }}
        onChange={(selectedDates) => {
          if (selectedDates.length === 2) {
            setDateRange(selectedDates);
          }
        }}
      />
    </div>
  );
};

export default DateRangePicker;
