"use client";
import dynamic from "next/dynamic";

const AddMoneySuccess = dynamic(
  () =>
    import(
      "@/components/dashboard/allDashboardComponent/AddMoney/AddMoneySuccess"
    ),
  { ssr: false }
);

const page = () => {
  return (
    <div>
      <AddMoneySuccess />
    </div>
  );
};

export default page;
