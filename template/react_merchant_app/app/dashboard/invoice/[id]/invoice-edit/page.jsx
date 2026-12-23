"use client";
import EditInvoice from "@/components/dashboard/allDashboardComponent/invoice/EditInvoice";
import { useParams } from "next/navigation";

const page = () => {
  const params = useParams();
  const invoiceId = params.id;
  return (
    <>
      <EditInvoice invoiceId={invoiceId} />
    </>
  );
};

export default page;
