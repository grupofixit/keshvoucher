"use client";
import InvoiceDetails from "@/components/dashboard/allDashboardComponent/invoice/InvoiceDetails";
import { useParams } from "next/navigation";

const page = () => {
  const params = useParams();
  const invoiceId = params.id;
  return (
    <>
      <InvoiceDetails invoiceId={invoiceId} />
    </>
  );
};

export default page;
