"use client";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/context/TranslationContext";
import { useUser } from "@/context/UserContext";
import ApiPath from "@/network/api/apiPath";
import NetworkService from "@/network/service/networkService";
import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";
import Flatpickr from "react-flatpickr";
import { toast } from "react-toastify";

const AccountSettings = () => {
  const network = new NetworkService();
  const [profileImage, setProfileImage] = useState(null);
  const [profilePreview, setProfilePreview] = useState(null);
  const [allCountry, setAllCountry] = useState([]);
  const { user, updateUser } = useUser();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [zip, setZip] = useState("");
  const [address, setAddress] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [loading, setLoading] = useState(false);
  const t = useT();

  // Fetch countries
  const fetchAllCountry = async () => {
    try {
      const res = await network.globalGet(ApiPath.allCountry);
      if (res.status === "completed") {
        setAllCountry(res.data.data);
      }
    } catch (err) {}
  };

  // Image upload handling
  const handleImageChange = (event) => {
    const file = event.target.files[0];
    if (file) {
      setProfileImage(file);
      const reader = new FileReader();
      reader.onload = (e) => {
        setProfilePreview(e.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleImageClick = () => {
    document.getElementById("imageUpload").click();
  };

  // Update profile
  const handleProfileUpdate = async (e) => {
    e.preventDefault();

    try {
      const formData = new FormData();
      formData.append("first_name", firstName);
      formData.append("last_name", lastName);
      formData.append("username", username);
      formData.append("email", email);
      formData.append("gender", gender);
      formData.append("date_of_birth", dateOfBirth);
      formData.append("phone", phone);
      formData.append("country", country);
      formData.append("city", city);
      formData.append("zip_code", zip);
      formData.append("address", address);

      if (profileImage) {
        formData.append("avatar", profileImage);
      }
      setLoading(true);
      const res = await network.postFormData(ApiPath.userProfile, formData);
      if (res.status === "completed") {
        const updatedUser = {
          ...user,
          user: {
            ...user.user,
            first_name: firstName,
            last_name: lastName,
            username,
            email,
            gender,
            date_of_birth: dateOfBirth,
            phone,
            country,
            city,
            zip_code: zip,
            address,
            avatar: profilePreview || res.data.data?.avatar || user.user.avatar,
          },
        };

        updateUser(updatedUser);
        setProfilePreview(null);
        setProfileImage(null);
        toast.success("Profile updated successfully!");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllCountry();
  }, []);

  // Load user data
  useEffect(() => {
    if (user && user.user) {
      const u = user.user;
      setFirstName(u.first_name || "");
      setLastName(u.last_name || "");
      setUsername(u.username || "");
      setEmail(u.email || "");
      setGender(
        u.gender
          ? u.gender.charAt(0).toUpperCase() + u.gender.slice(1).toLowerCase()
          : ""
      );
      setDateOfBirth(u.date_of_birth || "");
      setPhone(u.phone || "");
      setCountry(u.country || "");
      setCity(u.city || "");
      setZip(u.zip_code || "");
      setAddress(u.address || "");
      setJoiningDate(u.created_at || "");
    }
  }, [user, allCountry]);

  return (
    <div className="bg-white rounded-b-[8px] p-[20px]">
      <div className="max-w-[614px] mx-auto pt-[10px] pb-[30px]">
        <form onSubmit={handleProfileUpdate}>
          {/* Profile Picture */}
          <div className="flex justify-center mb-8">
            <div className="relative w-full">
              <div
                onClick={handleImageClick}
                className="w-full h-[123px] border border-dashed border-agent-input-border rounded-[16px] flex items-center justify-center cursor-pointer"
              >
                {profilePreview || user?.user?.avatar ? (
                  <img
                    src={profilePreview || user.user.avatar}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center text-gray-400">
                    <svg
                      className="w-12 h-12 mb-2"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                    </svg>
                    <span className="text-sm">Click to upload</span>
                  </div>
                )}
              </div>

              <div
                onClick={handleImageClick}
                className="absolute -bottom-2 rtl:-left-2 ltr:-right-2 bg-agent-primary p-2 rounded-full text-white cursor-pointer"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                >
                  <path
                    d="M13.332 4.16669H12.8254C12.6701 4.16856 12.5175 4.12632 12.3854 4.04489C12.2532 3.96346 12.1468 3.84618 12.0787 3.70669L11.4787 2.51335C11.3276 2.20783 11.0938 1.95086 10.8039 1.77171C10.5139 1.59256 10.1795 1.49842 9.8387 1.50002H6.1587C5.81788 1.49842 5.48345 1.59256 5.19351 1.77171C4.90357 1.95086 4.66976 2.20783 4.5187 2.51335L3.9187 3.70669C3.85055 3.84618 3.74421 3.96346 3.61203 4.04489C3.47985 4.12632 3.32727 4.16856 3.17203 4.16669H2.66536C2.17913 4.16669 1.71282 4.35984 1.369 4.70366C1.02519 5.04747 0.832031 5.51379 0.832031 6.00002V12.6667C0.832031 13.1529 1.02519 13.6192 1.369 13.963C1.71282 14.3069 2.17913 14.5 2.66536 14.5H13.332C13.8183 14.5 14.2846 14.3069 14.6284 13.963C14.9722 13.6192 15.1654 13.1529 15.1654 12.6667V6.00002C15.1654 5.51379 14.9722 5.04747 14.6284 4.70366C14.2846 4.35984 13.8183 4.16669 13.332 4.16669ZM7.9987 12.1667C7.30646 12.1667 6.62977 11.9614 6.0542 11.5768C5.47863 11.1922 5.03003 10.6456 4.76512 10.0061C4.50021 9.36654 4.4309 8.6628 4.56595 7.98387C4.701 7.30494 5.03434 6.6813 5.52382 6.19181C6.01331 5.70233 6.63695 5.36899 7.31588 5.23394C7.99482 5.09889 8.69855 5.1682 9.33809 5.43311C9.97763 5.69802 10.5243 6.14662 10.9088 6.72219C11.2934 7.29776 11.4987 7.97445 11.4987 8.66669C11.4969 9.5944 11.1276 10.4836 10.4716 11.1396C9.81563 11.7956 8.92641 12.1649 7.9987 12.1667Z"
                    fill="white"
                  />
                  <path
                    d="M8 11.168C9.38071 11.168 10.5 10.0487 10.5 8.66797C10.5 7.28726 9.38071 6.16797 8 6.16797C6.61929 6.16797 5.5 7.28726 5.5 8.66797C5.5 10.0487 6.61929 11.168 8 11.168Z"
                    fill="white"
                  />
                </svg>
              </div>

              <input
                id="imageUpload"
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="hidden"
              />
            </div>
          </div>
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="relative">
                  <input
                    type="text"
                    className="user-input user-input-left"
                    placeholder="First Name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                  <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                    <Icon
                      icon="hugeicons:user-02"
                      width="24"
                      height="24"
                      className="w-[18px] h-[18px] text-[#9E9A9F]"
                    />
                  </div>
                  <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                    <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                  </div>
                </div>
              </div>

              <div>
                <div className="relative">
                  <input
                    type="text"
                    className="user-input user-input-left"
                    placeholder="Last Name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                  <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                    <Icon
                      icon="hugeicons:user-03"
                      width="24"
                      height="24"
                      className="w-[18px] h-[18px] text-[#9E9A9F]"
                    />
                  </div>
                  <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                    <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="relative">
                  <input
                    type="text"
                    className="user-input bg-gray-50 user-input-left"
                    placeholder="Username"
                    value={username}
                    disabled
                  />
                  <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                    <Icon
                      icon="hugeicons:user-circle-02"
                      width="24"
                      height="24"
                      className="w-[18px] h-[18px] text-[#9E9A9F]"
                    />
                  </div>
                  <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                    <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                  </div>
                </div>
              </div>

              <div>
                <div className="relative">
                  <Select value={gender} onValueChange={setGender}>
                    <div className="absolute rtl:right-[16px] ltr:left-[16px] top-[50%] -translate-y-1/2">
                      <Icon
                        icon="hugeicons:location-user-01"
                        width="24"
                        height="24"
                        className="w-[18px] h-[18px] text-[#9E9A9F]"
                      />
                    </div>

                    <div className="absolute rtl:right-[42px] ltr:left-[42px] top-[50%] -translate-y-1/2">
                      <span className="block w-[2px] h-[14px] bg-[rgba(12,3,16,0.20)]"></span>
                    </div>
                    <SelectTrigger className="w-full !h-[52px] border border-[rgba(12,3,16,0.2)] rounded-[30px] text-agent-text ps-[52px]">
                      <SelectValue placeholder="Select Gender" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="Male">Male</SelectItem>
                        <SelectItem value="Female">Female</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* DOB + Email */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="relative">
                <Flatpickr
                  className="date-input date-input-left"
                  placeholder="Date of Birth"
                  value={dateOfBirth}
                  options={{
                    dateFormat: "Y-m-d",
                    mode: "single",
                    maxDate: "today",
                  }}
                  onChange={([d]) => {
                    if (d) {
                      const yyyy = d.getFullYear();
                      const mm = String(d.getMonth() + 1).padStart(2, "0");
                      const dd = String(d.getDate()).padStart(2, "0");
                      setDateOfBirth(`${yyyy}-${mm}-${dd}`);
                    }
                  }}
                />
                <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                  <Icon
                    icon="hugeicons:calendar-04"
                    width="24"
                    height="24"
                    className="w-[18px] h-[18px] text-[#9E9A9F]"
                  />
                </div>
                <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                  <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                </div>
              </div>

              <div>
                <div className="relative">
                  <input
                    type="email"
                    disabled
                    className="user-input bg-gray-50 user-input-left"
                    placeholder="Email"
                    value={email}
                  />
                  <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                    <Icon
                      icon="hugeicons:mail-01"
                      width="24"
                      height="24"
                      className="w-[18px] h-[18px] text-[#9E9A9F]"
                    />
                  </div>
                  <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                    <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="relative">
                  <input
                    type="text"
                    className="user-input user-input-left"
                    placeholder="Phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                    <Icon
                      icon="hugeicons:call"
                      width="24"
                      height="24"
                      className="w-[18px] h-[18px] text-[#9E9A9F]"
                    />
                  </div>
                  <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                    <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                  </div>
                </div>
              </div>

              <div>
                <div className="relative">
                  <Select
                    value={country}
                    onValueChange={(value) => setCountry(value)}
                  >
                    <div className="absolute rtl:right-[16px] ltr:left-[16px] top-[50%] -translate-y-1/2">
                      <Icon
                        icon="hugeicons:earth"
                        width="24"
                        height="24"
                        className="w-[18px] h-[18px] text-[#9E9A9F]"
                      />
                    </div>

                    <div className="absolute rtl:right-[42px] ltr:left-[42px] top-[50%] -translate-y-1/2">
                      <span className="block w-[2px] h-[14px] bg-[rgba(12,3,16,0.20)]"></span>
                    </div>
                    <SelectTrigger className="w-full !h-[52px] border border-[rgba(12,3,16,0.2)] rounded-[30px] text-agent-text ps-[52px]">
                      <SelectValue placeholder="Select Country">
                        {country && allCountry.length > 0
                          ? allCountry.find(
                              (c) =>
                                c.code?.toUpperCase() === country?.toUpperCase()
                            )?.name || country
                          : "Select Country"}
                      </SelectValue>
                    </SelectTrigger>

                    <SelectContent>
                      <SelectGroup>
                        {allCountry.map((c) => (
                          <SelectItem key={c.code} value={c.code}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="relative">
                  <input
                    type="text"
                    className="user-input user-input-left"
                    placeholder="City"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                  <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                    <Icon
                      icon="hugeicons:city-02"
                      width="24"
                      height="24"
                      className="w-[18px] h-[18px] text-[#9E9A9F]"
                    />
                  </div>
                  <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                    <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                  </div>
                </div>
              </div>

              <div>
                <div className="relative">
                  <input
                    type="text"
                    className="user-input user-input-left"
                    placeholder="ZIP"
                    value={zip}
                    onChange={(e) => setZip(e.target.value)}
                  />
                  <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                    <Icon
                      icon="hugeicons:pin-code"
                      width="24"
                      height="24"
                      className="w-[18px] h-[18px] text-[#9E9A9F]"
                    />
                  </div>
                  <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                    <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6">
              <div>
                <div className="relative">
                  <input
                    type="text"
                    className="user-input user-input-left"
                    placeholder="Address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                  <div className="icon absolute top-[50%] -translate-y-1/2 rtl:right-4 ltr:left-4">
                    <Icon
                      icon="hugeicons:home-06"
                      width="24"
                      height="24"
                      className="w-[18px] h-[18px] text-[#9E9A9F]"
                    />
                  </div>
                  <div className="absolute top-[50%] -translate-y-1/2 rtl:right-[43px] ltr:left-[43px]">
                    <span className="block w-[2px] h-[16px] bg-[rgba(12,3,16,0.20)]"></span>
                  </div>
                </div>
              </div>
            </div>

            {/* Submit button */}
            <div>
              <button
                className="group primary-button w-full"
                type="submit"
                disabled={loading}
              >
                <span className="primary-button-hover-effect"></span>
                <span className="primary-button-text">
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <Spinner />
                      {t("buttonText.updatingProfile")}
                    </div>
                  ) : (
                    t("buttonText.updateProfile")
                  )}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AccountSettings;
