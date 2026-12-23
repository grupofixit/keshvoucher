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
import { useEffect, useState } from "react";
import Flatpickr from "react-flatpickr";
import { toast } from "react-toastify";

const AccountSettings = () => {
  const network = new NetworkService();
  const [profileImage, setProfileImage] = useState(null);
  const [profilePreview, setProfilePreview] = useState(null);
  const [allCountry, setAllCountry] = useState([]);
  const { user, refreshUser, updateUser } = useUser();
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

  //get all country data
  const fetchAllCountry = async () => {
    try {
      const res = await network.globalGet(ApiPath.allCountry);
      if (res.status === "completed") {
        setAllCountry(res.data.data);
      }
    } finally {
    }
  };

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

  const handleProfileUpdate = async (e) => {
    e.preventDefault();

    try {
      setLoading(true);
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

      const res = await network.postFormData(ApiPath.userProfile, formData);
      if (res.status === "completed") {
        const updatedUser = {
          ...user,
          first_name: firstName,
          last_name: lastName,
          username: username,
          email: email,
          gender: gender,
          date_of_birth: dateOfBirth,
          phone: phone,
          country: country,
          city: city,
          zip_code: zip,
          address: address,
          avatar_path:
            profilePreview || res.data.data?.avatar_path || user.avatar_path,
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
    if (user) {
      setFirstName(user.first_name || "");
      setLastName(user.last_name || "");
      setUsername(user.username || "");
      setEmail(user.email || "");
      setGender(
        user.gender
          ? user.gender.charAt(0).toUpperCase() +
              user.gender.slice(1).toLowerCase()
          : ""
      );
      setDateOfBirth(user.date_of_birth || "");
      setPhone(user.phone || "");
      setCountry(user.country || "");
      setCity(user.city || "");
      setZip(user.zip_code || "");
      setAddress(user.address || "");
      setJoiningDate(user.created_at || "");
    }
  }, [user]);

  useEffect(() => {
    fetchAllCountry();
  }, []);

  return (
    <div>
      <div className="max-w-[786px] mx-auto">
        <form onSubmit={handleProfileUpdate}>
          <div className="flex justify-center mb-8">
            <div className="relative w-full">
              <div
                onClick={handleImageClick}
                className="w-full h-[123px] border-2 border-dashed border-user-input-border rounded-[16px] flex items-center justify-center cursor-pointer hover:bg-gray-50 transition-colors"
              >
                {profilePreview || user?.avatar_path ? (
                  <img
                    src={profilePreview || user?.avatar_path}
                    alt="Profile"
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
                className="absolute -bottom-2 rtl:-left-2 ltr:-right-2 bg-user-primary text-white p-2 rounded-full cursor-pointer shadow-lg transition-colors"
              >
                <svg
                  className="w-4 h-4"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z" />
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
                <label className="user-label">
                  {t("label.firstName")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="user-input"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </div>
              <div>
                <label className="user-label">
                  {t("label.lastName")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="user-input"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="user-label">
                  {t("label.userName")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="user-input bg-[rgba(116,69,255,0.04)]"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled
                />
              </div>
              <div>
                <label className="user-label">
                  {t("label.gender")} <span className="text-red-500">*</span>
                </label>
                <Select
                  key={gender}
                  value={gender}
                  onValueChange={(value) => setGender(value)}
                >
                  <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline bg-white cursor-pointer">
                    <SelectValue placeholder={t("placeholder.selectGender")} />
                  </SelectTrigger>

                  <SelectContent className="rounded-[16px]">
                    <SelectGroup>
                      <SelectItem value="Male">Male</SelectItem>
                      <SelectItem value="Female">Female</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="user-label">
                  {t("label.dateOfBirth")}{" "}
                  <span className="text-red-500">*</span>
                </label>
                <Flatpickr
                  className="date-input"
                  placeholder={t("placeholder.selectDate")}
                  options={{
                    dateFormat: "Y-m-d",
                    mode: "single",
                    maxDate: "today",
                  }}
                  value={dateOfBirth ? dateOfBirth : ""}
                  onChange={([selectedDate]) => {
                    if (selectedDate) {
                      const yyyy = selectedDate.getFullYear();
                      const mm = String(selectedDate.getMonth() + 1).padStart(
                        2,
                        "0"
                      );
                      const dd = String(selectedDate.getDate()).padStart(
                        2,
                        "0"
                      );
                      setDateOfBirth(`${yyyy}-${mm}-${dd}`);
                    } else {
                      setDateOfBirth("");
                    }
                  }}
                />
              </div>
              <div>
                <label className="user-label">
                  {t("label.emailAddress")}{" "}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  className="user-input bg-[rgba(116,69,255,0.04)]"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="user-label">
                  {t("label.phone")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="user-input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div>
                <label className="user-label">
                  {t("label.country")} <span className="text-red-500">*</span>
                </label>
                <Select
                  key={`${country}-${allCountry.length}`}
                  value={country}
                  onValueChange={(value) => setCountry(value)}
                >
                  <SelectTrigger className="w-full !h-[48px] border-2 border-user-input-border rounded-[16px] text-user-text focus:outline-none focus:shadow-outline bg-white cursor-pointer">
                    <SelectValue placeholder={t("placeholder.selectCountry")}>
                      {country && allCountry.length > 0
                        ? allCountry.find(
                            (c) =>
                              c.code?.toUpperCase() === country.toUpperCase()
                          )?.name || country
                        : "Select Country"}
                    </SelectValue>
                  </SelectTrigger>

                  <SelectContent className="rounded-[16px]">
                    <SelectGroup>
                      {allCountry.map((countryItem) => (
                        <SelectItem
                          key={countryItem.code}
                          value={countryItem.code}
                        >
                          {countryItem.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="user-label">
                  {t("label.city")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="user-input"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
              <div>
                <label className="user-label">
                  {t("label.zip")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="user-input"
                  value={zip}
                  onChange={(e) => setZip(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6">
              <div>
                <label className="user-label">
                  {t("label.address")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="user-input"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
            </div>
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
                      {t("buttonText.updating")}
                    </div>
                  ) : (
                    t("buttonText.saveChanges")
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
