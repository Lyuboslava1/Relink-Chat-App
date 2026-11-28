import { useContext, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { AppContext } from "../../state/app.context";
import { createInvitation } from "../../services/invitations.service";
import { toast } from "react-toastify";
import "./InviteTeamMember.css";

export default function InviteTeamMember({ onClose, team }) {
    const [email, setEmail] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const { userData } = useContext(AppContext);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key === "Escape") onClose();
        };

        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [onClose]);

    const handleAddMembers = async (e) => {
        e.preventDefault();

        if (isSubmitting) return;

        try {
            if (!team?.id || !team?.name) {
                toast.error("Please select a team first.");
                return;
            }

            if (!userData?.username) {
                toast.error("User information is not available.");
                return;
            }

            const normalizedEmail = email.trim().toLowerCase();

            if (!normalizedEmail) {
                toast.error("Please enter an email address.");
                return;
            }

            if (normalizedEmail === userData.email?.toLowerCase()) {
                toast.error("You cannot invite yourself.");
                return;
            }

            setIsSubmitting(true);

            const invitation = {
                type: "team",
                status: "pending",
                teamID: team.id,
                teamName: team.name,
                message: `You are invited to team ${team.name}`,
                email: normalizedEmail,
                senderUsername: userData.username,
                createdOn: Date.now(),
                updatedOn: Date.now()
            };

            await createInvitation(invitation);

            toast.success("Invitation sent successfully!");
            setEmail("");
            onClose();

        } catch (error) {
            console.error("Invitation error:", error);
            toast.error(error.message || "Failed to send invitation.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div
            className="invite-modal-overlay"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="invite-modal-box">
                <div className="invite-modal-header">
                    <h4 className="invite-modal-heading">
                        Invite Team Member
                    </h4>

                    <button
                        type="button"
                        onClick={onClose}
                        className="invite-modal-close-btn"
                        aria-label="Close"
                    >
                        &times;
                    </button>
                </div>

                <form onSubmit={handleAddMembers}>
                    <div className="invite-modal-field">
                        <input
                            id="invite-email"
                            name="email"
                            type="email"
                            required
                            autoComplete="email"
                            placeholder="Enter email address"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="invite-modal-input"
                        />
                    </div>

                    <div className="invite-modal-footer">
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="invite-modal-submit-btn"
                        >
                            {isSubmitting ? "Sending..." : "Send Invitation"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

InviteTeamMember.propTypes = {
    onClose: PropTypes.func.isRequired,
    team: PropTypes.shape({
        id: PropTypes.string,
        name: PropTypes.string,
    }),
};