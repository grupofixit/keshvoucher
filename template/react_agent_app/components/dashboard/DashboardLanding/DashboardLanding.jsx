"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import DashboardWallets from "./DashboardWallets";
import PaymentAnalysis from "./PaymentAnalysis";
import QuickLinks from "./QuickLinks";
import RecentTransaction from "./RecentTransaction";
import TransactionChart from "./TransactionChart";
import UserCard from "./UserCard";

const DashboardLanding = () => {
  const router = useRouter();

  useEffect(() => {
    router.refresh();
  }, []);

  return (
    <div className="dashboard-landing grid grid-cols-1 3xl:grid-cols-12 gap-[30px]">
      <div className="col-span-1 3xl:col-span-9 space-y-[30px]">
        <UserCard />
        <DashboardWallets />
        <TransactionChart />
      </div>
      <div className="col-span-1 3xl:col-span-3 space-y-[30px]">
        <QuickLinks />
        <PaymentAnalysis />
        <RecentTransaction />
      </div>
    </div>
  );
};

export default DashboardLanding;
