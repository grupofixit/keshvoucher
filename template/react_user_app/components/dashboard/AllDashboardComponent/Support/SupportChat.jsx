"use client";

import LoadingSpinner from "@/components/common/LoadingSpinner";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

const SupportChat = ({ ticketID }) => {
  const network = new NetworkService();
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [attachments, setAttachments] = useState([]);
  const fileInputRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [loadingCloseMessage, setLoadingCloseMessage] = useState(false);
  const [loadingSendMessage, setLoadingSendMessage] = useState(false);
  const router = useRouter();
  const messagesEndRef = useRef(null);
  const t = useT();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // fetch messages
  const fetchMessages = async () => {
    try {
      setLoading(true);
      const res = await network.get(ApiPath.supportChat(ticketID));
      if (res.status === "completed") {
        setMessages(res.data.data);
      }
    } finally {
      setLoading(false);
      setTimeout(scrollToBottom, 100);
    }
  };

  // send message
  const handleSendMessage = async () => {
    if (newMessage.trim() === "" && attachments.length === 0) {
      toast.error("Please enter a message");
      return;
    }
    const formData = new FormData();
    formData.append("message", newMessage);
    attachments.forEach((file) => {
      formData.append("attachments[]", file.file);
    });
    try {
      setLoadingSendMessage(true);
      const res = await network.postFormData(
        ApiPath.replyChat(ticketID),
        formData
      );
      if (res.status === "completed") {
        setNewMessage("");
        setAttachments([]);
        fetchMessages();
      }
    } finally {
      setLoadingSendMessage(false);
    }
  };

  // handle file upload
  const handleUploadClick = () => {
    fileInputRef.current.click();
  };

  // handle file change
  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    const newFiles = files.map((file) => ({
      id: Date.now() + Math.random(),
      file,
      preview: file.type.startsWith("image") ? URL.createObjectURL(file) : null,
    }));
    setAttachments((prev) => [...prev, ...newFiles]);
    e.target.value = "";
  };

  // remove attachment
  const removeAttachment = (id) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  // close message
  const handleCloseMessage = async () => {
    setLoadingCloseMessage(true);
    try {
      const res = await network.post(ApiPath.closeSupportTicket(ticketID), {});
      if (res.status === "completed") {
        toast.success("Message closed successfully!");
        setMessages((prev) => ({
          ...prev,
          ticket: {
            ...prev.ticket,
            status: "close",
          },
        }));
        router.push("/dashboard/support-ticket");
      }
    } finally {
      setLoadingCloseMessage(false);
    }
  };

  // effects
  useEffect(() => {
    fetchMessages();
  }, []);

  // Scroll when messages change
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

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

      <div className="bg-[rgba(116,69,255,0.06)] rounded-[16px] mb-[20px] lg:mb-[30px] py-[16px] lg:py-[18px] px-[18px] lg:px-[22px]">
        <div className="flex items-center gap-3 justify-between">
          {loading ? (
            <div className="h-[30px] bg-gray-200 rounded-md w-[10%] animate-pulse"></div>
          ) : (
            <h3 className="text-user-text font-bold text-[16px] lg:text-[18px]">
              {messages?.ticket?.title}{" "}
              {messages?.ticket?.uuid && `(${messages?.ticket?.uuid})`}
            </h3>
          )}
          {loading ? (
            <div className="h-[30px] bg-gray-200 rounded-md w-[5%] animate-pulse"></div>
          ) : (
            <div>
              {messages?.ticket?.status === "open" && (
                <button
                  className="h-[40px] px-[20px] flex items-center justify-center bg-user-error rounded-[8px] text-white text-[14px] font-bold cursor-pointer"
                  onClick={handleCloseMessage}
                  disabled={loadingCloseMessage}
                >
                  {loadingCloseMessage
                    ? t("buttonText.closing")
                    : t("buttonText.close")}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="border-2 border-[rgba(116,69,255,0.10)] rounded-[12px] flex flex-col h-[calc(100vh-280px)]">
        {loading ? (
          <div className="h-full flex justify-center items-center">
            <LoadingSpinner />
          </div>
        ) : messages?.ticket ? (
          <div className="flex-1 p-[20px] space-y-7 overflow-y-auto hide-scrollbar">
            <div className="flex justify-end">
              <div className="flex flex-row-reverse items-start gap-3 w-[90%] lg:w-[40%]">
                <div className="flex flex-col w-full">
                  <div className="bg-user-primary rounded-[14px] p-[14px]">
                    <p className="text-white text-[14px] font-medium">
                      {messages?.ticket?.message}
                    </p>
                    {messages?.ticket?.attachments?.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2 mb-2 last-of-type:mb-0">
                        {messages?.ticket?.attachments?.map(
                          (attachment, index) => (
                            <a
                              key={attachment.id}
                              href={attachment.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1"
                              key={index}
                            >
                              <Icon
                                icon="lucide:file"
                                width="24"
                                height="24"
                                className={`text-white h-[16px] w-[16px]`}
                              />
                              <span
                                className={`text-white text-xs font-semibold`}
                              >
                                {attachment.name}
                              </span>
                            </a>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
            {messages?.messages?.map((message) => (
              <div
                key={message.id}
                className={`${
                  message.is_admin === false ? "justify-end" : "justify-start"
                } flex`}
              >
                <div
                  className={`${
                    message.is_admin === false ? "flex-row-reverse" : "flex-row"
                  } flex items-start gap-3 w-[90%] lg:w-[40%] `}
                >
                  <div className="flex flex-col w-full">
                    <div
                      className={`${
                        message.is_admin === false
                          ? "bg-user-primary"
                          : "bg-[#F8F8F8]"
                      } rounded-[14px] p-[14px]`}
                    >
                      {message.is_admin === true && (
                        <div className="flex items-center mb-[12px] gap-2.5">
                          <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0">
                            <Image
                              src={message?.user?.avatar}
                              width={500}
                              height={500}
                              unoptimized
                              alt="admin image"
                              className="w-full h-full object-cover rounded-full"
                            />
                          </div>
                          <div className="flex flex-col gap-1 justify-center">
                            <p className="text-[15px] font-bold text-user-text">
                              {message.user.name}
                            </p>
                            <p className="text-[12px] font-semibold text-user-paragraph">
                              {message.user.email}
                            </p>
                          </div>
                        </div>
                      )}
                      <p
                        className={`${
                          message.is_admin === false
                            ? "text-white"
                            : "text-[rgba(45,45,45,0.80)]"
                        } text-[14px] font-medium`}
                      >
                        {message.message}
                      </p>
                      {message.attachments?.length > 0 && (
                        <div className="flex flex-col gap-[4px] mt-2 mb-2 last-of-type:mb-0">
                          <p
                            className={`${
                              message.is_admin === false
                                ? "text-white"
                                : "text-[rgba(45,45,45,0.80)]"
                            } text-[12px] font-bold`}
                          >
                            Attachments:
                          </p>
                          <div className="flex flex-col gap-1">
                            {message.attachments?.map((attachment, index) => (
                              <a
                                key={attachment.id}
                                href={attachment.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1"
                                key={index}
                              >
                                <Icon
                                  icon="lucide:file"
                                  width="24"
                                  height="24"
                                  className={`${
                                    message.is_admin === false
                                      ? "text-white"
                                      : "text-[rgba(45,45,45,0.80)]"
                                  } h-[16px] w-[16px]`}
                                />
                                <span
                                  className={`${
                                    message.is_admin === false
                                      ? "text-white"
                                      : "text-[rgba(45,45,45,0.80)]"
                                  } text-xs font-semibold`}
                                >
                                  {attachment.name}
                                </span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} className=""></div>
          </div>
        ) : null}
        {messages?.ticket?.status === "open" && (
          <div className="bg-white px-[20px] pb-[20px] pt-1 rounded-b-lg">
            <div className="upload-files pb-3 flex flex-wrap items-center gap-2">
              {attachments.map((item) => (
                <div
                  key={item.id}
                  className="relative border rounded-[14px] p-2 flex items-center gap-2 mt-2 me-2"
                >
                  {item.preview ? (
                    <Image
                      src={item.preview}
                      alt={item.file.name}
                      width={40}
                      height={40}
                      className="rounded-full object-cover w-7.5 h-7.5"
                    />
                  ) : (
                    <span>
                      <Icon
                        icon="lucide:file"
                        width="24"
                        height="24"
                        className="w-7.5 h-7.5 text-user-paragraph"
                      />
                    </span>
                  )}
                  <span className="text-xs text-user-paragraph truncate max-w-[120px]">
                    {item.file.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeAttachment(item.id)}
                    className="absolute -top-2 rtl:-left-2 ltr:-right-2 bg-user-error text-white rounded-full p-1"
                  >
                    <Icon
                      icon="lucide:x"
                      width="24"
                      height="24"
                      className="w-2.5 h-2.5"
                    />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-3 md:gap-7">
              <div className="flex-1 relative">
                <textarea
                  placeholder={t("placeholder.typeYourMessage")}
                  className="w-full h-[100px] px-4 py-3 bg-[#F8F8F8] rounded-[12px] focus:outline-none focus:ring-1 focus:ring-user-primary focus:border-transparent placeholder:text-user-paragraph placeholder:text-[14px] placeholder:font-normal"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-3 md:gap-6">
                <div>
                  <button
                    type="button"
                    onClick={handleUploadClick}
                    className="file-upload-btn cursor-pointer text-user-paragraph"
                  >
                    <Icon icon="lucide:paperclip" width="24" height="24" />
                  </button>
                  <input
                    type="file"
                    multiple
                    hidden
                    ref={fileInputRef}
                    onChange={handleFileChange}
                  />
                </div>
                <button
                  className="h-[44px] w-[44px] rounded-full bg-user-primary flex items-center justify-center text-white cursor-pointer"
                  onClick={handleSendMessage}
                  disabled={loadingSendMessage}
                >
                  {loadingSendMessage ? (
                    <Spinner />
                  ) : (
                    <Icon
                      icon="lucide:send-horizontal"
                      width="24"
                      height="24"
                      className="rtl:rotate-180"
                    />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SupportChat;
