"use client";
import VirtualCardDetails from "@/components/dashboard/AllDashboardComponent/VirtualCard/VirtualCardDetails";
import { useParams } from "next/navigation";

const page = () => {
  const params = useParams();
  const cardId = params.id;
  return (
    <>
      <VirtualCardDetails cardId={cardId} />
    </>
  );
};

export default page;
