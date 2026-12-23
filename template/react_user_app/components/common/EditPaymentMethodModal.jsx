import { Icon } from "@iconify/react";
import { createPortal } from "react-dom";

const EditPaymentMethodModal = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  modalWidth,
}) => {
  if (!isOpen) return null;

  const handleContentClick = (e) => e.stopPropagation();

  return createPortal(
    <div
      className="fixed inset-0 z-[99] flex items-center justify-center bg-[#00000071]"
      onClick={onClose}
    >
      <div
        className={`bg-white p-[20px] rounded-[16px] shadow-lg relative`}
        style={{ width: modalWidth || "100%", maxWidth: modalWidth || "514px" }}
        onClick={handleContentClick}
      >
        <div className="flex justify-between items-center mb-[40px] pb-[16px] border-b border-user-input-border">
          {title && (
            <h3 className="text-[18px] font-bold text-user-text">{title}</h3>
          )}
          <button onClick={onClose} className="cursor-pointer">
            <Icon
              icon="lucide:x"
              width="26"
              height="26"
              className="text-user-text"
            />
          </button>
        </div>

        <div>{children}</div>

        {footer && (
          <div className="mt-[40px] flex justify-center">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
};

export default EditPaymentMethodModal;
