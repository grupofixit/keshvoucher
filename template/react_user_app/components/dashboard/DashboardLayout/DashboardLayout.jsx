"use client";
import { useState } from "react";
import DashboardHeader from "../DashboardHeader/DashboardHeader";
import DashboardSidebar from "../DashboardSidebar/DashboardSidebar";

const DashboardLayout = ({ children }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  return (
    <div className="min-h-screen">
      <DashboardSidebar isOpen={isSidebarOpen} setIsOpen={setIsSidebarOpen} />
      <div className="flex-1 flex flex-col rtl:mr-0 ltr:ml-[0px] lg:rtl:mr-[288px] lg:ltr:ml-[288px]">
        <DashboardHeader onMenuClick={() => setIsSidebarOpen(true)} />
        <main className="flex-1 p-[10px] sm:p-[30px] bg-white">{children}</main>
      </div>
    </div>
  );
};

export default DashboardLayout;
