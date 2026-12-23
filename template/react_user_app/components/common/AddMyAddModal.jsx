import { Icon } from "@iconify/react";
import { createPortal } from "react-dom";

const AddMyAddModal = ({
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
      className="fixed inset-0 z-[99] flex items-center justify-center bg-[#00000034] px-4"
      onClick={onClose}
    >
      <div
        className="bg-white p-[20px] rounded-[16px] shadow-lg relative flex flex-col"
        style={{
          width: modalWidth || "100%",
          maxWidth: modalWidth || "514px",
          maxHeight: "95vh",
        }}
        onClick={handleContentClick}
      >
        <div className="flex justify-between items-center mb-[16px] pb-[16px] border-b border-user-input-border flex-shrink-0">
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

        <div className="overflow-y-auto flex-1 pr-1">{children}</div>

        {footer && (
          <div className="mt-[24px] flex justify-center flex-shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};

export default AddMyAddModal;
