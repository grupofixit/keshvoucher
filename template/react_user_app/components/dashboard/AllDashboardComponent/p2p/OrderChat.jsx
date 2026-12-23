"use client";
import UserBadge from "@/components/common/UserBadge";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useT } from "@/context/TranslationContext";
import { CreatedAtFormatDate } from "@/utils/utils";
import { Icon } from "@iconify/react";
import Image from "next/image";
import { useEffect, useRef } from "react";

const OrderChat = ({
  orderDetails,
  message,
  userMessage,
  setUserMessage,
  attachments,
  setAttachments,
  sendMessageLoading,
  handleSendMessage,
  handleOpenLink,
}) => {
  const fileInputRef = useRef(null);
  const scrollRef = useRef(null);
  const t = useT();
  const role = orderDetails?.role;
  const isBuyer =
    role?.isBuyer === true ||
    role?.is_buyer === true ||
    String(role?.isBuyer).toLowerCase() === "true" ||
    String(role?.is_buyer).toLowerCase() === "true";
  const counterparty = isBuyer ? role?.seller : role?.buyer;
  const counterpartyDisplayName =
    counterparty?.name || counterparty?.username || "User";
  const counterpartyUsername = counterparty?.username || "User";
  const counterpartyInitial = counterpartyDisplayName.charAt(0).toUpperCase();
  console.log("orderDetails", orderDetails);

  const handleUploadClick = () => fileInputRef.current.click();

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const newFile = {
      id: Date.now(),
      file,
      preview: file.type.startsWith("image") ? URL.createObjectURL(file) : null,
    };
    setAttachments([newFile]);
    e.target.value = "";
  };

  const removeAttachment = (id) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [message?.messages]);

  return (
    <div className="border border-user-border rounded-[22px] p-5 sm:p-[30px] bg-[#F5F7F9] h-fit">
      {/* Seller Info Header */}
      <div className="flex items-start gap-4 pb-7.5 border-b border-user-border">
        <div className="relative inline-block">
          <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
            {counterpartyInitial}
          </div>
        </div>
        <div className="-translate-y-1.5">
          <div className="flex items-center gap-1.5">
            <h3 className="text-user-text text-[16px] font-bold mb-1">
              {counterpartyUsername}
            </h3>
            {counterparty?.is_verified_trader === true ? (
              <UserBadge badgeType="verified" />
            ) : null}
          </div>
          <p className="text-user-paragraph text-[13px] font-medium">
            {counterpartyDisplayName}
          </p>
        </div>
      </div>

      <div className="pt-7.5">
        {/* Messages List */}
        <div className="space-y-7 h-[380px] overflow-y-auto" ref={scrollRef}>
          {message?.messages?.length === 0 && (
            <p className="text-user-paragraph text-[14px] font-medium text-center">
              {t("p2p.noMessageFound")}
            </p>
          )}
          {message?.messages?.map((msg) => (
            <div
              key={msg.id}
              className={`${msg.is_me ? "justify-end" : "justify-start"} flex`}
            >
              <div
                className={`${
                  msg.is_me ? "flex-row-reverse w-[89%]" : "flex-row"
                } flex items-start gap-3`}
              >
                <div>
                  <div className="flex items-end gap-3">
                    {!msg.is_me && (
                      <div className="flex items-center gap-2.5">
                        {msg.sender_type === "admin" ? (
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div className="relative inline-block cursor-help">
                                  <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
                                    A
                                  </div>
                                </div>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>{t("p2p.thisMessageIsFromAdmin")}</p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        ) : (
                          <div className="relative inline-block">
                            <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
                              {msg?.sender?.name?.charAt(0).toUpperCase()}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="flex flex-col gap-1">
                      <p
                        className={`${
                          msg.is_me ? "bg-[#F4F0FF]" : "bg-white"
                        } text-[14px] font-medium px-3.5 py-2.5 rounded-[14px] text-[rgba(45,45,45,0.80)]`}
                      >
                        {msg?.message}
                      </p>
                      {msg?.attachment && (
                        <button
                          type="button"
                          onClick={() => handleOpenLink(msg?.attachment?.path)}
                          className="text-xs text-user-primary underline px-1 cursor-pointer text-left"
                        >
                          {t("p2p.viewAttachment")}
                        </button>
                      )}
                      <span
                        className={`text-[11px] font-semibold text-user-paragraph px-1 ${
                          msg.is_me ? "text-right" : "text-left"
                        }`}
                      >
                        <CreatedAtFormatDate createdAt={msg?.created_at} />
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Input Area */}
        <div className="pt-1">
          <div className="upload-files pb-3 flex flex-wrap items-center gap-2">
            {attachments.map((item) => (
              <div
                key={item.id}
                className="relative border rounded-[14px] p-2 flex items-center gap-2 mt-2 me-2 bg-white"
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
          {orderDetails?.chat_enabled === true && (
            <div className="flex items-center gap-3">
              <div className="flex-1 relative">
                <textarea
                  placeholder={t("p2p.typeYourMessage")}
                  className="w-full h-[50px] px-4 py-3 bg-white rounded-[32px] focus:outline-none focus:ring-1 focus:ring-user-primary focus:border-transparent placeholder:text-user-paragraph placeholder:text-[14px] placeholder:font-normal"
                  value={userMessage}
                  onChange={(e) => setUserMessage(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-3">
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
                    hidden
                    ref={fileInputRef}
                    onChange={handleFileChange}
                  />
                </div>
                <button
                  className="h-[44px] w-[44px] rounded-full bg-user-primary flex items-center justify-center text-white cursor-pointer"
                  onClick={handleSendMessage}
                  disabled={sendMessageLoading}
                >
                  {sendMessageLoading ? (
                    <Spinner />
                  ) : (
                    <Icon
                      icon="lucide:send-horizontal"
                      width="24"
                      height="24"
                    />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OrderChat;
