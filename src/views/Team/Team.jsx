import { useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { AppContext } from "../../state/app.context";
import PropTypes from 'prop-types';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { removeUserFromTeam, deleteTeam } from "../../services/teams.service";
import InviteTeamMember from "../InviteTeamMember/InviteTeamMember";
import { capitalizeFirstLetter } from "../../services/channels.service";
import './Team.css';
import { onValue, ref } from "firebase/database";
import { db } from "../../config/firebase-config";

const AVATAR_COLORS = ['#5865f2', '#3ba55d', '#faa61a', '#eb459e', '#ed4245', '#9b59b6', '#1abc9c'];

const colorFor = (name = '') => {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

/**
 * Team component that displays detailed information about the team,
 * including team members, the team owner, and functionality to invite members
 * or remove them from the team.
 *
 * @component
 * @param {object} props.team - The team data to display. If not provided, uses data from localStorage.
 * @param {function} props.onClose - Callback function to handle the closing of the team panel.
 */
export default function Team({ team, onClose }) {

    const location = useLocation();
    const [currentTeam, setCurrentTeam] = useState(team || location.state?.team);
    const [isPopupOpen, setIsPopupOpen] = useState(false);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const { userData } = useContext(AppContext);
    const [isTeamInfoVisible, setIsTeamsInfoVisible] = useState(false);
    const [members, setMembers] = useState(currentTeam?.members || {});

    useEffect(() => {

        if (!team) {
            const savedTeam = localStorage.getItem('selectedTeam');
            onClose();
            if (savedTeam) {
                try {
                    const parsedTeam = JSON.parse(savedTeam);
                    setCurrentTeam(parsedTeam);
                   
                } catch (error) {
                    toast.error(`Failed to parse team from localStorage: ${error}`);
                }
            }
        } else {
            setCurrentTeam(team || location.state?.team);
        }

    }, [userData, location.state, team]);

   
useEffect(() => {
    if (!currentTeam?.id) return;

    const unsubscribe = onValue(
        ref(db, `teams/${currentTeam.id}/members`),
        (snapshot) => setMembers(snapshot.val() || {}),
        (error) => console.error("Failed to load team members:", error)
    );

    return () => unsubscribe();
}, [currentTeam?.id]);

    const handleAddClick = () => {
        setIsPopupOpen(true);
    };

    const handleClosePopup = () => {
        setIsPopupOpen(false);
    };

    const toggleDropdown = () => {
        setIsDropdownOpen(!isDropdownOpen);
    };

    const handleToggleTeamsList = () => {
        setIsTeamsInfoVisible(!isTeamInfoVisible);
    };

   const handleRemoveMember = async (username) => {
    const isLastOther = otherMembers.length === 1 && otherMembers[0] === username;

    const message = isLastOther
        ? `${username} is the last member of "${currentTeam.name}". Removing them will permanently delete the team, all its channels and their messages. Continue?`
        : `Confirm removal of ${username} from ${currentTeam.name}`;

    if (!window.confirm(message)) return;

    try {
        if (!isLastOther) {
            await removeUserFromTeam(username, currentTeam.id);
            toast.success(`${username} was removed from the team.`);
            return;
        }

        const channelIds = await deleteTeam(currentTeam.id);

        try {
            const saved = JSON.parse(localStorage.getItem('selectedTeam'));
            if (saved?.id === currentTeam.id) localStorage.removeItem('selectedTeam');
        } catch {
            /* ignore */
        }

        channelIds.forEach((id) =>
            window.dispatchEvent(new CustomEvent('channels-changed', { detail: { leftId: id } }))
        );
        window.dispatchEvent(new CustomEvent('teams-changed', { detail: { deletedId: currentTeam.id } }));

        toast.info(`Team "${currentTeam.name}" was deleted because it had no members.`);
        onClose();
    } catch (error) {
        console.error(`Member removal failed ${error}`);
        toast.error(`Failed to remove ${username}: ${error.message || error}`);
    }
};

    const memberNames = Object.keys(members || {});
    const isOwner = userData?.username === currentTeam?.owner;
    const otherMembers = memberNames.filter((m) => m !== currentTeam?.owner);
    const hasNoOtherMembers = otherMembers.length === 0;

    return (
        <div className="team-container">
            {currentTeam ? (
                <>
                    <div className="team-header-row">
                        <h3 className="team-title">
                            {capitalizeFirstLetter(currentTeam?.name)}
                        </h3>

                        <div className="team-buttons-wrapper">
                            <button
                                type="button"
                                onClick={handleToggleTeamsList}
                                aria-expanded={isTeamInfoVisible}
                                aria-label="Team details"
                                title="Team details"
                                className={`team-toggle-btn ${isTeamInfoVisible ? 'active' : ''}`}
                            >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <path d="M5.3 9.3a1 1 0 0 1 1.4 0l5.3 5.29 5.3-5.3a1 1 0 1 1 1.4 1.42l-6 6a1 1 0 0 1-1.4 0l-6-6a1 1 0 0 1 0-1.41Z" />
                                </svg>
                            </button>
                        </div>
                    </div>

                    {isOwner && hasNoOtherMembers && (
                        <div className="team-empty-banner">
                            <p className="team-meta-text">This team has no members yet.</p>
                            <button type="button" onClick={handleAddClick} className="team-invite-btn">
                                Invite people
                            </button>
                        </div>
                    )}

                    {isTeamInfoVisible && (
                        <div className="team-info-dropdown">
                            {currentTeam.owner && (
                                <div className="team-meta-item">
                                    <p className="team-meta-text">
                                        <strong>Owner:</strong> {currentTeam.owner}
                                    </p>
                                </div>
                            )}
                            {currentTeam.createdOn && (
                                <div className="team-meta-item">
                                    <p className="team-meta-text">
                                        <strong>Created On:</strong>{" "}
                                        {new Date(currentTeam.createdOn).toLocaleDateString()}
                                    </p>
                                </div>
                            )}

                            {isOwner && (
                                <div className="team-invite-section">
                                    <button
                                        type="button"
                                        onClick={handleAddClick}
                                        className="team-invite-btn"
                                    >
                                        Invite people
                                    </button>
                                </div>
                            )}

                            <div className="team-members-container">
                                {memberNames.length > 0 ? (
                                    <div className="team-members-wrapper">
                                        <button
                                            type="button"
                                            onClick={toggleDropdown}
                                            aria-expanded={isDropdownOpen}
                                            className="team-members-toggle-btn"
                                        >
                                            <span>
                                                {isDropdownOpen ? "Hide Members" : "Show Members"}
                                            </span>
                                            <span>{memberNames.length}</span>
                                        </button>
                                        {isDropdownOpen && (
                                            <ul className="team-members-list team-members-scroll">
                                                {memberNames.map((memberKey) => (
                                                    <li key={memberKey} className="team-member-item">
                                                        <span
                                                            className="team-member-avatar"
                                                            style={{ background: colorFor(memberKey) }}
                                                            aria-hidden="true"
                                                        >
                                                            {memberKey.charAt(0).toUpperCase()}
                                                        </span>
                                                        <span className="team-member-name">{memberKey}</span>
                                                        {memberKey === currentTeam.owner && (
                                                            <span className="team-owner-tag">Owner</span>
                                                        )}
                                                        {isOwner && memberKey !== currentTeam.owner && (
                                                            <button
                                                                type="button"
                                                                className="team-member-remove-btn"
                                                                onClick={() => handleRemoveMember(memberKey)}
                                                                aria-label={`Remove ${memberKey}`}
                                                                title="Remove from team"
                                                            >
                                                                &times;
                                                            </button>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                ) : (
                                    <p className="team-no-members">No members found</p>
                                )}
                            </div>
                        </div>
                    )}

                    {isOwner && isPopupOpen && (
                        <InviteTeamMember
                            onClose={handleClosePopup}
                            team={currentTeam}
                        />
                    )}
                </>
            ) : (
                <>
                    <h3 className="team-title">Team</h3>
                    <p className="team-no-selected">No team selected</p>
                </>
            )}
        </div>
    );
};

Team.propTypes = {
    team: PropTypes.shape({
        id: PropTypes.string,
        name: PropTypes.string,
        owner: PropTypes.string,
        createdOn: PropTypes.number,
        members: PropTypes.objectOf(PropTypes.number)
    }),
    onClose: PropTypes.func.isRequired
};