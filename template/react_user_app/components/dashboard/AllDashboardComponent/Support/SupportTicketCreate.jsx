"use client";

import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import { File, Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "react-toastify";

const SupportTicketCreate = () => {
  const network = new NetworkService();
  const [attachments, setAttachments] = useState([null]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const fileInputRefs = useRef([]);
  const router = useRouter();
  const t = useT();

  // add new attachment slot
  const addNewAttachmentSlot = () => {
    setAttachments((prev) => [...prev, null]);
  };

  // handle file change
  const handleFileChange = (e, index) => {
    const file = e.target.files[0];
    if (file) {
      setAttachments((prev) =>
        prev.map((item, i) => (i === index ? file : item))
      );
    }
  };

  // remove file
  const removeFile = (index) => {
    if (attachments.length === 1) return;
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  // handle submit
  const handleSubmit = async () => {
    const formData = new FormData();
    formData.append("title", title);
    formData.append("message", description);
    attachments.forEach((file) => {
      if (file) formData.append("attachments[]", file);
    });
    try {
      setLoading(true);
      const res = await network.postFormData(
        ApiPath.createSupportTicket,
        formData
      );
      if (res.status === "completed") {
        toast.success("Ticket created successfully!");
        setTitle("");
        setDescription("");
        setAttachments([null]);
        router.push(
          `/dashboard/support-ticket/${res.data.data.uuid}/support-chat`
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Link
        href="/dashboard/support-ticket"
        className="text-user-text text-[14px] font-bold flex items-center gap-2 hover:underline hover:text-user-primary transition-all duration-300 ease-in-out mb-3"
      >
        <Icon
          icon="lucide:arrow-left"
          width="20"
          height="20"
          className="w-[20px] h-[20px]"
        />
        {t("buttonText.backButton")}
      </Link>
      <div className="max-w-[514px] mx-auto">
        <h3 className="text-xl font-bold text-user-text mb-8.5">
          {t("title.addNewTicketTitle")}
        </h3>

        <div>
          <div className="space-y-6">
            <div>
              <label className="user-label">
                {t("label.title")} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className="user-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div>
              <label className="user-label">
                {t("label.description")} <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={6}
                className="user-textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-4">
                <label className="user-label !mb-0">
                  {t("label.attachments")}{" "}
                  <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={addNewAttachmentSlot}
                  className="h-[36px] flex items-center gap-[6px] border-2 border-[rgba(116,69,255,0.50)] rounded-[8px] px-[10px] text-[14px] font-bold text-user-text cursor-pointer transition-all duration-300 ease-in-out hover:bg-user-primary hover:text-white hover:border-user-primary"
                >
                  <Icon icon="lucide:plus" width="20" height="20" />
                  {t("buttonText.addAttachment")}
                </button>
              </div>

              <div className="mt-4 space-y-3">
                {attachments.map((file, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-center px-3 py-3 rounded-[16px] h-[120px] border-2 border-dashed border-user-input-border relative"
                  >
                    <div className="flex items-center gap-3">
                      {file ? (
                        <div className="relative w-[100px] h-[100px]">
                          {file.type.startsWith("image/") ? (
                            <img
                              src={URL.createObjectURL(file)}
                              alt={file.name}
                              className="w-full h-full object-cover rounded-md border"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gray-300 rounded-md border">
                              <File className="w-10 h-10 text-gray-500" />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) =>
                                prev.map((item, i) =>
                                  i === index ? null : item
                                )
                              )
                            }
                            className="absolute top-1 rtl:left-1 ltr:right-1 bg-user-error rounded-full p-1 shadow-md text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div
                          onClick={() => fileInputRefs.current[index].click()}
                          className="cursor-pointer flex flex-col items-center gap-2"
                        >
                          <Upload className="w-[17px] h-[17px] text-user-paragraph" />
                          <span className="text-user-paragraph text-[12px] font-bold">
                            Upload file
                          </span>
                        </div>
                      )}
                    </div>

                    <input
                      type="file"
                      ref={(el) => (fileInputRefs.current[index] = el)}
                      className="hidden"
                      onChange={(e) => handleFileChange(e, index)}
                    />

                    {attachments.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeFile(index)}
                        className="text-user-error absolute top-3 rtl:left-3 ltr:right-3"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="flex justify-end mt-7">
            <button
              className="group primary-button w-full"
              onClick={handleSubmit}
              disabled={loading}
            >
              <span className="primary-button-hover-effect"></span>
              <span className="primary-button-text">
                {loading
                  ? t("buttonText.creatingTicket")
                  : t("buttonText.createTicket")}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SupportTicketCreate;
