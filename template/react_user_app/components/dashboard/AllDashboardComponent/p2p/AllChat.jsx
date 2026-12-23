"use client";
import { Icon } from "@iconify/react";
import Image from "next/image";
import { useRef, useState } from "react";

const AllChat = () => {
  const is_admin = false;
  const [showChatList, setShowChatList] = useState(false);

  // Attachment state and refs
  const [attachments, setAttachments] = useState([]);
  const fileInputRef = useRef(null);

  // Handle file upload click
  const handleUploadClick = () => {
    fileInputRef.current.click();
  };

  // Handle file change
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

  // Remove attachment
  const removeAttachment = (id) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="border border-user-border rounded-[22px] h-[calc(100vh-240px)] overflow-hidden relative">
      <div className="flex h-full relative">
        {showChatList && (
          <div
            className="absolute inset-0 bg-black/40 z-30 xl:hidden"
            onClick={() => setShowChatList(false)}
          />
        )}
        <div
          className={`chat-list absolute xl:static top-0 left-0 h-full w-[85%] sm:w-[350px] 2xl:w-[400px] 3xl:w-[515px] bg-white z-40 p-5 2xl:p-7.5 rtl:border-l ltr:border-r border-user-border transform transition-transform duration-300 ${showChatList ? "translate-x-0" : "-translate-x-full"} xl:translate-x-0`}
        >
          <button
            onClick={() => setShowChatList(false)}
            className="xl:hidden absolute top-1 right-1 text-user-paragraph"
          >
            <Icon icon="lucide:x" width="20" height="20" />
          </button>

          <div className="mb-7.5">
            <input
              type="text"
              placeholder="Search Name"
              className="user-input !border"
            />
          </div>

          <div className="h-[calc(100%-80px)] overflow-auto">
            <div className="space-y-[22px]">
              <div className="flex items-start gap-3 sm:gap-4 p-3 sm:p-3.5 bg-[#F5F7F9] hover:bg-[#F5F7F9] rounded-[16px] cursor-pointer">
                <div className="relative inline-block">
                  <div className="inline-flex items-center justify-center h-8 sm:h-10 w-8 sm:w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
                    M
                  </div>
                  <span className="block h-2.5 w-2.5 bg-[#ADADAD] rounded-full border border-white absolute bottom-0 right-0"></span>
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-4 mb-1">
                    <h3 className="text-user-text text-[14px] sm:text-[16px] font-bold">
                      Master_Money_Trader
                    </h3>
                    <p className="text-user-paragraph text-[12px] font-medium relative after:absolute after:top-1/2 after:-translate-y-1/2 after:w-[6px] after:h-[6px] after:rounded-full after:bg-gray-400 ltr:after:-left-2 rtl:after:-right-2">
                      12:12AM
                    </p>
                  </div>

                  <p className="text-user-paragraph text-[14px] font-normal">
                    I’m 30 years old, earning about $60,000 annually...
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 sm:gap-4 p-3 sm:p-3.5 hover:bg-[#F5F7F9] rounded-[16px] cursor-pointer">
                <div className="relative inline-block">
                  <div className="inline-flex items-center justify-center h-8 sm:h-10 w-8 sm:w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
                    J
                  </div>
                  <span className="block h-2.5 w-2.5 bg-[#ADADAD] rounded-full border border-white absolute bottom-0 right-0"></span>
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-4 mb-1">
                    <h3 className="text-user-text text-[14px] sm:text-[16px] font-bold">
                      John Doe
                    </h3>
                    <p className="text-user-paragraph text-[12px] font-medium relative after:absolute after:top-1/2 after:-translate-y-1/2 after:w-[6px] after:h-[6px] after:rounded-full after:bg-gray-400 ltr:after:-left-2 rtl:after:-right-2">
                      12:12AM
                    </p>
                  </div>

                  <p className="text-user-paragraph text-[14px]">
                    Hello there...
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="chats w-full xl:w-[calc(100%-350px)] 2xl:w-[calc(100%-400px)] 3xl:w-[calc(100%-515px)] h-full p-5 relative">
          <button
            onClick={() => setShowChatList(true)}
            className="xl:hidden absolute top-3 left-3 z-20 h-[30px] w-[30px] rounded-full bg-user-primary text-white flex items-center justify-center shadow-md"
          >
            <Icon icon="lucide:menu" width="16" height="16" />
          </button>

          {/* Messages */}
          <div className="h-[calc(100%-90px)] xl:h-[calc(100%-60px)] mt-10 xl:mt-0">
            <div className="space-y-7 h-full overflow-auto pb-5">
              {/* user message box */}
              <div
                className={`${
                  is_admin === true ? "justify-end" : "justify-start"
                } flex`}
              >
                <div
                  className={`${
                    is_admin === true
                      ? "flex-row-reverse w-[70%] 2xl:w-[40%]"
                      : "flex-row"
                  } flex items-start gap-3`}
                >
                  <div className="flex flex-col w-full">
                    <div className={`flex items-end gap-3`}>
                      {is_admin === false && (
                        <div className="flex items-center gap-2.5">
                          <div className="relative inline-block">
                            <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
                              M
                            </div>
                          </div>
                        </div>
                      )}
                      <p
                        className={`${
                          is_admin === true
                            ? "bg-user-primary text-white"
                            : "bg-[#F8F8F8] w-[70%] 2xl:w-[40%]"
                        } text-[14px] font-medium px-3.5 py-2.5 rounded-[14px] text-[rgba(45,45,45,0.80)]`}
                      >
                        Lorem ipsum dolor, sit amet consectetur adipisicing
                        elit. Soluta, at repellat, assumenda alias facilis
                        facere exercitationem architecto aliquid provident a
                        rerum,
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* admin message box */}
              <div
                className={`${
                  is_admin === false ? "justify-end" : "justify-start"
                } flex`}
              >
                <div
                  className={`${
                    is_admin === false
                      ? "flex-row-reverse w-[70%] 2xl:w-[40%]"
                      : "flex-row"
                  } flex items-start gap-3`}
                >
                  <div className="flex flex-col w-full">
                    <div className={`flex items-end gap-3`}>
                      {is_admin === true && (
                        <div className="flex items-center gap-2.5">
                          <div className="relative inline-block">
                            <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
                              M
                            </div>
                          </div>
                        </div>
                      )}
                      <p
                        className={`${
                          is_admin === false
                            ? "bg-user-primary text-white"
                            : "bg-[#F8F8F8] w-[70%] 2xl:w-[40%]"
                        } text-[14px] font-medium px-3.5 py-2.5 rounded-[14px] text-[rgba(45,45,45,0.80)]`}
                      >
                        Lorem ipsum dolor, sit amet consectetur adipisicing
                        elit. Soluta, at repellat, assumenda alias facilis
                        facere exercitationem architecto aliquid provident a
                        rerum, ratione placeat rem quasi officia accusamus?
                        Ratione corporis nihil, neque eveniet debitis doloremque
                        veritatis? Nobis, alias accusamus dolorum pariatur optio
                        dolores aliquam saepe amet quaerat ullam quidem ad
                        repellendus.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* user message box */}
              <div
                className={`${
                  is_admin === true ? "justify-end" : "justify-start"
                } flex`}
              >
                <div
                  className={`${
                    is_admin === true
                      ? "flex-row-reverse w-[70%] 2xl:w-[40%]"
                      : "flex-row"
                  } flex items-start gap-3`}
                >
                  <div className="flex flex-col w-full">
                    <div className={`flex items-end gap-3`}>
                      {is_admin === false && (
                        <div className="flex items-center gap-2.5">
                          <div className="relative inline-block">
                            <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
                              M
                            </div>
                          </div>
                        </div>
                      )}
                      <p
                        className={`${
                          is_admin === true
                            ? "bg-user-primary text-white"
                            : "bg-[#F8F8F8] w-[70%] 2xl:w-[40%]"
                        } text-[14px] font-medium px-3.5 py-2.5 rounded-[14px] text-[rgba(45,45,45,0.80)]`}
                      >
                        Lorem ipsum dolor, sit amet consectetur adipisicing
                        elit. Soluta, at repellat, assumenda alias facilis
                        facere exercitationem architecto aliquid provident a
                        rerum,
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* admin message box */}
              <div
                className={`${
                  is_admin === false ? "justify-end" : "justify-start"
                } flex`}
              >
                <div
                  className={`${
                    is_admin === false
                      ? "flex-row-reverse w-[70%] 2xl:w-[40%]"
                      : "flex-row"
                  } flex items-start gap-3`}
                >
                  <div className="flex flex-col w-full">
                    <div className={`flex items-end gap-3`}>
                      {is_admin === true && (
                        <div className="flex items-center gap-2.5">
                          <div className="relative inline-block">
                            <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-[rgba(45,45,45,0.70)] text-white text-[18px] font-bold">
                              M
                            </div>
                          </div>
                        </div>
                      )}
                      <p
                        className={`${
                          is_admin === false
                            ? "bg-user-primary text-white"
                            : "bg-[#F8F8F8] w-[70%] 2xl:w-[40%]"
                        } text-[14px] font-medium px-3.5 py-2.5 rounded-[14px] text-[rgba(45,45,45,0.80)]`}
                      >
                        Lorem ipsum dolor, sit amet consectetur adipisicing
                        elit. Soluta, at repellat, assumenda alias facilis
                        facere exercitationem architecto aliquid provident a
                        rerum, ratione placeat rem quasi officia accusamus?
                        Ratione corporis nihil, neque eveniet debitis doloremque
                        veritatis? Nobis, alias accusamus dolorum pariatur optio
                        dolores aliquam saepe amet quaerat ullam quidem ad
                        repellendus.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-1 relative">
              <div className="pb-3 flex flex-wrap gap-2 absolute bottom-[50px] left-0 w-full bg-white">
                {attachments.map((item) => (
                  <div
                    key={item.id}
                    className="relative border rounded-[14px] p-2 flex items-center gap-2 bg-white"
                  >
                    {item.preview ? (
                      <Image
                        src={item.preview}
                        alt=""
                        width={40}
                        height={40}
                        className="rounded-full w-7 h-7 object-cover"
                      />
                    ) : (
                      <Icon icon="lucide:file" width="20" height="20" />
                    )}

                    <span className="text-xs truncate max-w-[120px]">
                      {item.file.name}
                    </span>

                    <button
                      onClick={() => removeAttachment(item.id)}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1"
                    >
                      <Icon icon="lucide:x" width="12" height="12" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <textarea
                  placeholder="Type message..."
                  className="flex-1 h-[50px] px-4 py-3 bg-[#F8F8F8] rounded-[32px] outline-none"
                />

                <button onClick={handleUploadClick}>
                  <Icon icon="lucide:paperclip" width="24" height="24" />
                </button>

                <input
                  type="file"
                  multiple
                  hidden
                  ref={fileInputRef}
                  onChange={handleFileChange}
                />

                <button className="h-[44px] w-[44px] rounded-full bg-user-primary text-white flex items-center justify-center">
                  <Icon
                    icon="lucide:send-horizontal"
                    width="20"
                    height="20"
                    className="rtl:rotate-180"
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AllChat;
