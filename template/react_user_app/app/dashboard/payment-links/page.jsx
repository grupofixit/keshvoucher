import PaymentLinkList from "@/components/dashboard/AllDashboardComponent/CreatePaymentLink/PaymentLinkList";

export const metadata = {
  title: "Payment Links",
};

const page = () => {
  return (
    <>
      <PaymentLinkList />
    </>
  );
};

export default page;
