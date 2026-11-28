import { useState, useContext, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import { AppContext } from "../../state/app.context";
import { defaultPhotoUrl } from "../../common/constants";
import { updateAccountInfoDB, updateUserEmail, updateUserPassword } from "../../services/users.service";
import PresenceDot from "../../components/PresenceDot/PresenceDot";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./Profile.css";

export default function Profile({ onClose }) {
  const { userData, user, setAppState } = useContext(AppContext);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [base64Image, setBase64Image] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [imagePreview, setImagePreview] = useState(defaultPhotoUrl);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (userData) {
      setUsername(userData.username || "");
      setEmail(userData.email || user?.email || "");
      setPhoneNumber(userData.phone || "");
      setImagePreview(userData.photoURL || defaultPhotoUrl);
    }
  }, [userData, user]);

  const handleClose = () => {
    onClose?.();
  };

  const clearFileInput = () => {
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const hasCustomPhoto = imagePreview !== defaultPhotoUrl;

  const isDirty =
    Boolean(userData) &&
    (email.trim() !== (userData.email || user?.email || "") ||
      phoneNumber.trim() !== (userData.phone || "") ||
      base64Image !== null ||
      removeImage ||
      oldPassword !== "" ||
      newPassword !== "");

  const handleReset = () => {
    setEmail(userData?.email || user?.email || "");
    setPhoneNumber(userData?.phone || "");
    setImagePreview(userData?.photoURL || defaultPhotoUrl);
    setBase64Image(null);
    setRemoveImage(false);
    setOldPassword("");
    setNewPassword("");
    clearFileInput();
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image.");
      e.target.value = "";
      return;
    }

    if (file.size > 1024 * 1024) {
      toast.error("Image size must be less than 1 MB!");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        setBase64Image(reader.result);
        setImagePreview(reader.result);
        setRemoveImage(false);
        toast.success("Image selected successfully!");
      }
    };

    reader.onerror = () => {
      toast.error("Failed to read image.");
    };

    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setBase64Image(null);
    setImagePreview(defaultPhotoUrl);
    setRemoveImage(true);
    clearFileInput();
  };

  const handleSave = async (e) => {
    e.preventDefault();

    if (!userData?.username) {
      toast.error("User information is missing.");
      return;
    }

    if (!email.trim()) {
      toast.error("Email is required.");
      return;
    }

    const emailChanged =
      email.trim().toLowerCase() !==
      (user?.email || userData.email || "").toLowerCase();

    const passwordChanged = newPassword.trim().length > 0;

    if ((emailChanged || passwordChanged) && !oldPassword) {
      toast.error("Enter your current password first.");
      return;
    }

    if (passwordChanged && newPassword.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }

    setLoading(true);

    try {
      if (emailChanged) {
        await updateUserEmail(email.trim(), oldPassword);
      }

      if (passwordChanged) {
        await updateUserPassword(oldPassword, newPassword);
      }

      const updatedData = {
        username: username,
        email: email.trim(),
        phone: phoneNumber.trim(),
        photoURL: removeImage
          ? defaultPhotoUrl
          : base64Image || userData.photoURL || defaultPhotoUrl
      };

      await updateAccountInfoDB(userData.username, updatedData);

      const newLocalData = {
        ...userData,
        ...updatedData
      };

      setAppState((prev) => ({
        ...prev,
        userData: newLocalData
      }));

      localStorage.setItem(
        "loggedUserData",
        JSON.stringify(newLocalData)
      );

      setOldPassword("");
      setNewPassword("");
      setBase64Image(null);
      setRemoveImage(false);
      clearFileInput();

      toast.success("Profile updated successfully!");

    } catch (error) {
      console.error("Profile update error:", error);

      toast.error(
        error.message || "Failed to update profile."
      );

    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="profile-page">
      <div className="profile-top">
        <div>
          <h2 className="profile-title">Account settings</h2>
          <p className="profile-subtitle">Manage your profile details, contact info and security.</p>
        </div>
        {onClose && (
          <button
            type="button"
            className="profile-close-btn"
            onClick={handleClose}
            aria-label="Close"
          >
            &times;
          </button>
        )}
      </div>

      <div className="profile-card">
        <div className="profile-card-body">
          <div className="profile-avatar-container">
            <label
              htmlFor="profileImage"
              className="profile-avatar-wrapper"
              title="Change profile picture"
            >
              <img
                src={imagePreview}
                alt="User avatar"
                className="profile-avatar-img"
              />
              <span className="profile-avatar-overlay">Change</span>
            </label>

            <PresenceDot username={userData?.username} />
          </div>

          <div className="profile-identity">
            <h3 className="profile-username">{username || "User"}</h3>
            <p className="profile-hint">JPG, PNG or GIF up to 1 MB</p>
          </div>

          <div className="profile-photo-actions">
            <input
              id="profileImage"
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="profile-file-input"
            />
            <label htmlFor="profileImage" className="profile-upload-label">
              Change picture
            </label>

            {hasCustomPhoto && (
              <button
                type="button"
                className="profile-remove-photo-btn"
                onClick={handleRemoveImage}
                disabled={loading}
              >
                Remove picture
              </button>
            )}
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="profile-form">
        <section className="profile-section">
          <h3 className="profile-section-title">Contact details</h3>
          <div className="profile-grid">
            <div className="profile-form-control">
              <label className="profile-label" htmlFor="email">
                Email address
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="profile-input"
                placeholder="Enter email address"
                required
              />
            </div>

            <div className="profile-form-control">
              <label className="profile-label" htmlFor="phone">
                Phone number
              </label>
              <input
                id="phone"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="profile-input"
                placeholder="Enter phone number"
              />
            </div>
          </div>
        </section>

        <section className="profile-section">
          <h3 className="profile-section-title">Password &amp; security</h3>
          <p className="profile-hint">
            Enter your current password whenever changing your email or password.
          </p>
          <div className="profile-grid">
            <div className="profile-form-control">
              <label className="profile-label" htmlFor="oldPassword">
                Current password
              </label>
              <input
                id="oldPassword"
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                className="profile-input"
                placeholder="Required for email/password changes"
                autoComplete="current-password"
              />
            </div>

            <div className="profile-form-control">
              <label className="profile-label" htmlFor="newPassword">
                New password
              </label>
              <input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="profile-input"
                placeholder="Leave empty to keep current password"
                autoComplete="new-password"
              />
            </div>
          </div>
        </section>

        {isDirty && (
          <div className="profile-unsaved-bar" role="status">
            <span className="profile-unsaved-text">
              You have unsaved changes
            </span>
            <div className="profile-actions">
              <button
                type="button"
                className="profile-reset-btn"
                onClick={handleReset}
                disabled={loading}
              >
                Reset
              </button>
              <button
                type="submit"
                className="profile-submit-btn"
                disabled={loading}
              >
                {loading ? "Saving..." : "Save changes"}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

Profile.propTypes = {
  onClose: PropTypes.func,
};