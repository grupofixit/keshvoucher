"use client";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { File, Upload, X } from "lucide-react";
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
          `/dashboard/support-tickets/${res.data.data.uuid}/support-chat`
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2 justify-between items-center mb-[35px]">
        <h4 className="text-[24px] font-semibold text-agent-text">
          {t("title.addNewTicket")}
        </h4>
      </div>
      <div className="bg-white rounded-[8px] p-[30px]">
        <div className="max-w-[514px] mx-auto">
          <div>
            <div className="space-y-6">
              <div>
                <input
                  type="text"
                  className="user-input"
                  placeholder={`${t("label.title")} *`}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div>
                <textarea
                  rows={6}
                  className="user-textarea"
                  placeholder={`${t("label.description")} *`}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div>
                <div className="flex items-end justify-end mb-4">
                  <div>
                    <button
                      type="button"
                      onClick={addNewAttachmentSlot}
                      className="h-[30px] flex items-center justify-center gap-2 bg-agent-primary text-white rounded-[30px] px-[14px] text-[14px] font-bold"
                    >
                      {t("buttonText.addAttachment")}
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {attachments.map((file, index) => (
                    <div
                      key={index}
                      className="h-[140px] relative border border-dashed border-[rgba(12,3,16,0.16)] rounded-[20px] cursor-pointer flex items-center justify-center"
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
                              className="absolute top-1 rtl:left-1 ltr:right-1 bg-agent-error rounded-full p-1 shadow-md text-white"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div
                            onClick={() => fileInputRefs.current[index].click()}
                            className="cursor-pointer flex flex-col items-center gap-2"
                          >
                            <Upload className="w-[17px] h-[17px] text-agent-paragraph" />
                            <span className="text-agent-paragraph text-[12px] font-bold">
                              {t("authPages.uploadFile")}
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
                          className="text-agent-error absolute top-3 rtl:left-3 ltr:right-3"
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
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <Spinner />
                      {t("buttonText.adding")}
                    </div>
                  ) : (
                    t("buttonText.addTicket")
                  )}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SupportTicketCreate;
