import { useContext, useEffect, useState, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import PropTypes from "prop-types";
import { toast } from "react-toastify";
import { get, ref } from "firebase/database";
import { db } from "../../config/firebase-config";
import { getTeamInfoById } from "../../services/teams.service";
import { capitalizeFirstLetter, getChannelsMembersByID, leaveChannel, removeUserFromChannel, deleteChannelById } from "../../services/channels.service";
import AddChannelMembers from "../../views/AddChannelMembers/AddChannelMembers";
import { AppContext } from "../../state/app.context";
import "./ChannelInfo.css";
import "react-toastify/dist/ReactToastify.css";


export function ChannelInfo({ channel, onClose, onLeave }) {
    const { userData } = useContext(AppContext);

    const [currentChat, setCurrentChat] = useState(() => {
        if (channel) return channel;

        try {
            const savedChat = sessionStorage.getItem("selectedChat");
            return savedChat ? JSON.parse(savedChat) : null;
        } catch (error) {
            console.error("Failed to parse saved chat:", error);
            return null;
        }
    });

    const [teamName, setTeamName] = useState("General");
    const [members, setMembers] = useState([]);
    const [isPopupOpen, setIsPopupOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [removingMember, setRemovingMember] = useState(null);
    const [dbOwner, setDbOwner] = useState(null);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    useEffect(() => {
        if (channel) {
            setCurrentChat(channel);
        }
    }, [channel]);

    
    useEffect(() => {
        if (!currentChat?.id) return;

        (async () => {
            try {
                const snap = await get(ref(db, `channels/${currentChat.id}`));
                const data = snap.val();
                if (mountedRef.current && data) {
                    setDbOwner(data.owner || data.createdBy || data.creator || null);
                }
            } catch (error) {
                console.error("Failed to read channel owner:", error);
            }
        })();
    }, [currentChat?.id]);

    const ownerName =
        currentChat?.owner || currentChat?.createdBy || currentChat?.creator || dbOwner || null;
    const isOwner = Boolean(userData?.username) && ownerName === userData.username;

    const loadChannelData = useCallback(async () => {
        if (!currentChat?.id) return;

        setIsLoading(true);
        try {
            const [team, channelMembers] = await Promise.all([
                currentChat.team
                    ? getTeamInfoById(currentChat.team)
                    : Promise.resolve(null),
                getChannelsMembersByID(currentChat.id),
            ]);

            if (!mountedRef.current) return;

            setTeamName(team?.name ? capitalizeFirstLetter(team.name) : "General");
            setMembers(channelMembers || []);
        } catch (error) {
            console.error("Error loading channel information:", error);
        } finally {
            if (mountedRef.current) setIsLoading(false);
        }
    }, [currentChat]);

    useEffect(() => {
        loadChannelData();
    }, [loadChannelData]);

    const handleAddClick = () => {
        if (!isOwner) return; 
        setIsPopupOpen(true);
    };

    const handleClosePopup = async () => {
        setIsPopupOpen(false);
        await loadChannelData();
    };

const handleRemoveMember = async (username) => {
    if (!isOwner || !currentChat?.id || username === userData.username) return;

    
    const others = members.filter((m) => m !== userData.username);
    const isLastOther = others.length === 1 && others[0] === username;

    const name = currentChat.name?.toLowerCase();
    const message = isLastOther
        ? `${username} is the last member of #${name}. Removing them will permanently delete the channel and its messages. Continue?`
        : `Remove ${username} from #${name}?`;

    if (!window.confirm(message)) return;

    setRemovingMember(username);
    try {
        if (!isLastOther) {
            await removeUserFromChannel(username, currentChat.id);
            setMembers((prev) => prev.filter((m) => m !== username));
            toast.success(`${username} was removed from the channel.`);
            return;
        }

        await deleteChannelById(currentChat.id, currentChat.team);
        window.dispatchEvent(
            new CustomEvent('channels-changed', { detail: { leftId: currentChat.id } })
        );
        toast.info(`#${name} was deleted because it had no members.`);

        if (onLeave) onLeave(currentChat);
        else onClose();
    } catch (error) {
        console.error("Failed to remove member:", error);
        toast.error(`Failed to remove ${username}: ${error.message || error}`);
    } finally {
        if (mountedRef.current) setRemovingMember(null);
    }
};


const deleteIfEmpty = async () => {
    const snap = await get(ref(db, `channels/${currentChat.id}/members`));
    const remaining = Object.keys(snap.val() || {});
    if (remaining.length > 1) return false;

    await deleteChannelById(currentChat.id, currentChat.team);
    window.dispatchEvent(
        new CustomEvent('channels-changed', { detail: { leftId: currentChat.id } })
    );
    return true;
};

const handleLeaveChannel = async () => {
    if (!currentChat?.id || !userData?.username) return;

    const willBeDeleted = members.length <= 2;
    const confirmation = window.confirm(
        willBeDeleted
            ? "You are the last member besides the owner. If you leave, the channel will be deleted. Continue?"
            : "Are you sure you want to leave this chat?"
    );
    if (!confirmation) return;

    try {
        await leaveChannel(userData.username, currentChat.id, currentChat.name);

        const deleted = await deleteIfEmpty();
        if (deleted) {
            toast.info(`#${currentChat.name?.toLowerCase()} was deleted because only the owner was left.`);
        }

        if (onLeave) onLeave(currentChat);
        else onClose();
    } catch (error) {
        console.error("Failed to leave channel:", error);
        toast.error(`Failed to leave channel: ${error.message || error}`);
    }
};

    
    return createPortal(
        <div className="channel-modal-overlay">
            <div className="channel-modal-container">

                {/* Header */}
                <div className="channel-modal-header">
                    <h2 className="channel-modal-title">Channel Information</h2>

                    <button
                        type="button"
                        className="channel-close-btn"
                        onClick={onClose}
                        aria-label="Close channel information"
                    >
                        &times;
                    </button>
                </div>

                {/* Channel information */}
                <div className="channel-modal-body">
                    <div className="channel-meta-info">
                        <p>
                            Chat Name:{" "}
                            <strong> {currentChat.name?.toLowerCase()}</strong>
                        </p>

                        <p>
                            Team: <strong>{teamName}</strong>
                        </p>
                    </div>

                    {/* Members section */}
                    <div className="channel-members-header-row">
                        <h3 className="channel-members-heading">Chat Members</h3>

                        {isOwner && (
                            <button
                                type="button"
                                className="channel-btn-add"
                                onClick={handleAddClick}
                            >
                                Add Member
                            </button>
                        )}
                    </div>

                    {isLoading ? (
                        <p className="channel-no-members">Loading members...</p>
                    ) : (
                        <ul className="channel-members-list">
                            {members.length > 0 ? (
                                members.map((member) => (
                                    <li
                                        key={member.id || member}
                                        className="channel-member-item"
                                    >
                                        <span className="channel-member-name">{member}</span>

                                        {member === ownerName && (
                                            <span className="channel-owner-tag">Owner</span>
                                        )}

                                        {isOwner && member !== userData.username && (
                                            <button
                                                type="button"
                                                className="channel-member-remove-btn"
                                                onClick={() => handleRemoveMember(member)}
                                                disabled={removingMember === member}
                                                aria-label={`Remove ${member}`}
                                                title="Remove from channel"
                                            >
                                                &times;
                                            </button>
                                        )}
                                    </li>
                                ))
                            ) : (
                                <li className="channel-no-members">No members found</li>
                            )}
                        </ul>
                    )}

                    {/* Add members popup */}
                    {isOwner && isPopupOpen && (
                        <AddChannelMembers
                            onClose={handleClosePopup}
                            teamId={currentChat.team}
                            channel={currentChat}
                        />
                    )}
                </div>

                {/* Footer */}
                {!isOwner && (
                <div className="channel-modal-footer">
                    <button
                        type="button"
                        className="channel-leave-btn"
                        onClick={handleLeaveChannel}
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="16"
                            height="16"
                            fill="currentColor"
                            viewBox="0 0 16 16"
                            aria-hidden="true"
                        >
                            <path
                                fillRule="evenodd"
                                d="M10 3.5a.5.5 0 0 1 .5-.5h3A1.5 1.5 0 0 1 15 4.5v7a1.5 1.5 0 0 1-1.5 1.5h-3a.5.5 0 0 1 0-1h3a.5.5 0 0 0 .5-.5v-7a.5.5 0 0 0-.5-.5h-3a.5.5 0 0 1-.5-.5z"
                            />
                            <path
                                fillRule="evenodd"
                                d="M4.854 8.354a.5.5 0 0 1 0-.708l3-3a.5.5 0 1 1 .707.707L6.207 7.5H13.5a.5.5 0 0 1 0 1H6.207l2.354 2.354a.5.5 0 1 1-.707.707l-3-3z"
                            />
                        </svg>
                        Leave Channel
                    </button>
                </div>
                 )}
            </div>
        </div>,
        document.body
    );
}

ChannelInfo.propTypes = {
    onClose: PropTypes.func.isRequired,
    onLeave: PropTypes.func,
    channel: PropTypes.shape({
        name: PropTypes.string,
        id: PropTypes.string,
        createdOn: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        members: PropTypes.object,
        messages: PropTypes.object,
        team: PropTypes.string,
        owner: PropTypes.string,
    }),
};
