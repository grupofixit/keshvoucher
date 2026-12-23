import BillPayment from "@/components/dashboard/AllDashboardComponent/BillPayment/BillPayment";
import BillPaymentHistory from "@/components/dashboard/AllDashboardComponent/BillPayment/BillPaymentHistory";

export const metadata = {
  title: "Bill Payment",
};

const page = () => {
  return (
    <div className="space-y-12">
      <BillPayment />
      <BillPaymentHistory />
    </div>
  );
};

export default page;
