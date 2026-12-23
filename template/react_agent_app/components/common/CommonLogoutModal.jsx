import { Icon } from "@iconify/react";
import { createPortal } from "react-dom";

const CommonLogoutModal = ({ isOpen, onClose, children, footer }) => {
  if (!isOpen) return null;

  const handleContentClick = (e) => e.stopPropagation();

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#00000034]"
      onClick={onClose}
    >
      <div
        className={`bg-white p-[20px] sm:p-[30px] rounded-[12px] shadow-lg relative w-[300px] sm:w-[514px]`}
        onClick={handleContentClick}
      >
        <button
          className="absolute top-[20px] rtl:left-[20px] ltr:right-[20px]"
          onClick={onClose}
        >
          <Icon
            icon="hugeicons:cancel-01"
            width="24"
            height="24"
            className="text-agent-paragraph"
          />
        </button>
        <div>{children}</div>

        {footer && (
          <div className="mt-[40px] flex justify-center gap-3">{footer}</div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default CommonLogoutModal;
