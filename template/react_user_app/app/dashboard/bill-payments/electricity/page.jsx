import ElectricityBillPayment from "@/components/dashboard/AllDashboardComponent/BillPayment/ElectricityBillPayment";

export const metadata = {
  title: "Electricity Bill Payment",
};

const page = () => {
  return (
    <>
      <ElectricityBillPayment />
    </>
  );
};

export default page;
