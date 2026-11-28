import { useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { get, ref } from "firebase/database";
import { db } from "../../config/firebase-config";
import { AppContext } from "../../state/app.context";
import { getTeamMembersNames } from "../../services/teams.service";
import PropTypes from "prop-types";
import { addUserToChannel } from "../../services/channels.service";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./AddChannelMembers.css";

const toUsernames = (members) => {
    if (!members) return [];
    const list = Array.isArray(members) ? members : Object.keys(members);
    return list
        .map((m) => (typeof m === "string" ? m : m?.username))
        .filter(Boolean);
};

export default function AddChannelMembers({ onClose, teamId, channel }) {
    const { userData } = useContext(AppContext);

    const [selectedOptions, setSelectedOptions] = useState([]);
    const [teamMembers, setTeamMembers] = useState([]);
    const [emptyReason, setEmptyReason] = useState('');
    const [isLoadingList, setIsLoadingList] = useState(true);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        let cancelled = false;

        const loadMembers = async () => {
            setIsLoadingList(true);
            try {
                if (!channel?.id) return;

                let resolvedTeamId = teamId;
                if (!resolvedTeamId) {
                    const teamSnap = await get(ref(db, `channels/${channel.id}/team`));
                    resolvedTeamId = teamSnap.exists() ? teamSnap.val() : null;
                }

                if (!resolvedTeamId) {
                    if (!cancelled) setEmptyReason("Този канал няма зададен екип (липсва поле team).");
                    return;
                }

                const [members, channelSnap] = await Promise.all([
                    getTeamMembersNames(resolvedTeamId),
                    get(ref(db, `channels/${channel.id}/members`)),
                ]);

                const allTeam = toUsernames(members);
                const alreadyInChannel = channelSnap.exists() ? Object.keys(channelSnap.val()) : [];

                const available = allTeam.filter((u) => !alreadyInChannel.includes(u));

                if (cancelled) return;
                setTeamMembers(available);

                if (allTeam.length <= 1) {
                    setEmptyReason("В екипа няма други потребители освен теб.");
                } else if (available.length === 0) {
                    setEmptyReason("Всички от екипа вече са в този канал.");
                } else {
                    setEmptyReason('');
                }
            } catch (error) {
                console.error("Error loading team members:", error);
                if (!cancelled) setEmptyReason(`Грешка при зареждане: ${error.message}`);
            } finally {
                if (!cancelled) setIsLoadingList(false);
            }
        };

        loadMembers();
        return () => { cancelled = true; };
    }, [teamId, channel?.id]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [onClose]);

    const toggleMember = (name) => {
        setSelectedOptions((prev) =>
            prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
        );
    };

    const allSelected = teamMembers.length > 0 && selectedOptions.length === teamMembers.length;

    const handleSelectAll = () => {
        setSelectedOptions(allSelected ? [] : [...teamMembers]);
    };

    const handleAddMembers = async () => {
        if (!selectedOptions.length) {
            toast.warn("Please select at least one member to add.");
            return;
        }
        if (!channel?.id) {
            toast.error("No active channel found.");
            return;
        }

        try {
            setIsLoading(true);
            await Promise.all(
                selectedOptions.map((username) => addUserToChannel(channel.id, username))
            );
            toast.success("Members added successfully!");
            onClose();
        } catch (error) {
            console.error("Error adding channel members:", error);
            toast.error(error.message || "Failed to add members.");
        } finally {
            setIsLoading(false);
        }
    };

    return createPortal(
        <div
            className="add-modal-overlay"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="add-modal-container" role="dialog" aria-modal="true" aria-label="Add members">
                <button type="button" onClick={onClose} className="add-close-btn" aria-label="Close">
                    &times;
                </button>

                <h3 className="add-title">Add members</h3>

                {isLoadingList ? (
                    <p className="add-note">Зареждане...</p>
                ) : teamMembers.length === 0 ? (
                    <p className="add-note">{emptyReason || "Няма кого да добавиш."}</p>
                ) : (
                    <ul className="add-list">
                        <li>
                            <label className="add-row">
                                <input type="checkbox" checked={allSelected} onChange={handleSelectAll} />
                                <span>Select all</span>
                            </label>
                        </li>
                        {teamMembers.map((member) => (
                            <li key={member}>
                                <label className="add-row">
                                    <input
                                        type="checkbox"
                                        checked={selectedOptions.includes(member)}
                                        onChange={() => toggleMember(member)}
                                    />
                                    <span>{member}</span>
                                </label>
                            </li>
                        ))}
                    </ul>
                )}

                <div className="add-footer">
                    <button type="button" className="add-cancel-btn" onClick={onClose}>
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleAddMembers}
                        className="add-submit-btn"
                        disabled={isLoading || selectedOptions.length === 0}
                    >
                        {isLoading ? "Adding..." : `Add${selectedOptions.length ? ` (${selectedOptions.length})` : ''}`}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}

AddChannelMembers.propTypes = {
    onClose: PropTypes.func.isRequired,
    teamId: PropTypes.string,
    channel: PropTypes.object,
};