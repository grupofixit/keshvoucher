import ScanQrCode from "@/components/auth/Register/ScanQrCode";

export const metadata = {
  title: "Register - Scan QR Code",
  description: "Create your account",
};

const page = () => {
  return (
    <>
      <ScanQrCode />
    </>
  );
};

export default page;
