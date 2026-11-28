import { useContext, useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { onValue, ref } from "firebase/database";
import { db } from "../../config/firebase-config";
import { AppContext } from "../../state/app.context";
import Teams from "../../views/Teams/Teams";
import InviteTeamMember from "../../views/InviteTeamMember/InviteTeamMember";
import { removeUserFromTeam, deleteTeam } from "../../services/teams.service";
import { capitalizeFirstLetter } from "../../services/channels.service";

const AVATAR_COLORS = ['#5865f2', '#3ba55d', '#faa61a', '#eb459e', '#ed4245', '#9b59b6', '#1abc9c'];


const colorFor = (name = '') => {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

const readSavedTeam = () => {
    try {
        return JSON.parse(localStorage.getItem('selectedTeam'));
    } catch {
        return null;
    }
};

const memberNamesOf = (members) => (Array.isArray(members) ? members : Object.keys(members || {}));

export default function TeamSwitcher({ team }) {
    const { userData } = useContext(AppContext);
    const navigate = useNavigate();
    const currentTeam = team || readSavedTeam();

    const [open, setOpen] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);
    const [isInviteOpen, setIsInviteOpen] = useState(false);
    const [showMembers, setShowMembers] = useState(false);
    const [members, setMembers] = useState(() => memberNamesOf(currentTeam?.members));
    const rootRef = useRef(null);

    useEffect(() => {
        setShowMembers(false);
    }, [currentTeam?.id]);

    
    useEffect(() => {
        if (!currentTeam?.id) return undefined;

        const unsubscribe = onValue(
            ref(db, `teams/${currentTeam.id}/members`),
            (snapshot) => setMembers(Object.keys(snapshot.val() || {})),
            (error) => console.error("Failed to load team members:", error)
        );

        return () => unsubscribe();
    }, [currentTeam?.id]);

    useEffect(() => {
        if (!open) return undefined;
        const popupOpen = createOpen || isInviteOpen;

        const handleMouseDown = (e) => {
            if (popupOpen) return;
            if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
        };
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && !popupOpen) setOpen(false);
        };

        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleMouseDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open, createOpen, isInviteOpen]);

    const isOwner = Boolean(userData?.username) && userData.username === currentTeam?.owner;
    const hasNoOtherMembers = members.filter((m) => m !== currentTeam?.owner).length === 0;
    const teamName = currentTeam?.name ? capitalizeFirstLetter(currentTeam.name) : 'Select a team';
    const letter = currentTeam?.name ? teamName.charAt(0).toUpperCase() : '?';

    const handleRemoveMember = async (username) => {
        if (!isOwner || !currentTeam?.id) return;
        if (!window.confirm(`Confirm removal of ${username} from ${currentTeam.name}`)) return;

        try {
            await removeUserFromTeam(username, currentTeam.id);
        } catch (error) {
            toast.error(`Member removal failed: ${error.message || error}`);
        }
    };

    const handleDeleteTeam = async () => {
        if (!isOwner || !currentTeam?.id) return;

        if (!window.confirm(`Are you sure you want to delete team "${currentTeam.name}"? This action cannot be undone.`)) {
            return;
        }

        try {
            await deleteTeam(currentTeam.id);
            localStorage.removeItem('selectedTeam');
            toast.success("Team deleted successfully!");
            setOpen(false);
            navigate("/home");
            window.location.reload();
        } catch (error) {
            toast.error(`Failed to delete team: ${error.message || error}`);
        }
    };

    return (
        <div className="sn-switcher" ref={rootRef}>
            <button
                type="button"
                className="sn-team-btn"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                aria-haspopup="true"
                title="Switch team or see team details"
            >
                <span
                    className="sn-team-avatar"
                    style={{ background: currentTeam?.imageUrl ? 'transparent' : colorFor(currentTeam?.name) }}
                    aria-hidden="true"
                >
                    {currentTeam?.imageUrl ? <img src={currentTeam.imageUrl} alt="" /> : letter}
                </span>
                <span className="sn-team-name">{teamName}</span>
                <svg
                    className={`sn-chevron ${open ? 'is-open' : ''}`}
                    width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"
                >
                    <path d="M5.3 9.3a1 1 0 0 1 1.4 0l5.3 5.29 5.3-5.3a1 1 0 1 1 1.4 1.42l-6 6a1 1 0 0 1-1.4 0l-6-6a1 1 0 0 1 0-1.41Z" />
                </svg>
            </button>

            {open && (
                <div className="sn-popover">
                    <div className="sn-pop-title">Your teams</div>
                    <Teams onSelected={() => setOpen(false)} onModalChange={setCreateOpen} />

                    {currentTeam && (
                        <>
                            <div className="sn-pop-sep" />
                            <div className="sn-pop-title">{teamName}</div>

                            {currentTeam.owner && (
                                <p className="sn-pop-meta"><strong>Owner:</strong> {currentTeam.owner}</p>
                            )}
                            {currentTeam.createdOn && (
                                <p className="sn-pop-meta">
                                    <strong>Created:</strong> {new Date(currentTeam.createdOn).toLocaleDateString()}
                                </p>
                            )}

                            {isOwner && (
                                <>
                                    {hasNoOtherMembers && (
                                        <p className="sn-pop-meta">This team has no members yet.</p>
                                    )}
                                    <button
                                        type="button"
                                        className="sn-pop-action"
                                        onClick={() => {
                                            setOpen(false);
                                            setIsInviteOpen(true);
                                        }}
                                    >
                                        <span>Invite people</span>
                                    </button>
                                </>
                            )}

                            <button
                                type="button"
                                className="sn-pop-action"
                                onClick={() => setShowMembers((v) => !v)}
                                aria-expanded={showMembers}
                            >
                                <span>{showMembers ? 'Hide members' : 'Show members'}</span>
                                <span className="sn-pop-count">{members.length}</span>
                            </button>

                            {showMembers && (
                                <ul className="sn-members">
                                    {members.length === 0 && <li className="sn-pop-meta">No members found</li>}
                                    {members.map((name) => (
                                        <li key={name} className="sn-member">
                                            <span
                                                className="sn-member-avatar presence-avatar-wrap"
                                                style={{ background: colorFor(name) }}
                                                aria-hidden="true"
                                            >
                                                {name.charAt(0).toUpperCase()}
                                            </span>
                                            <span className="sn-member-name">{name}</span>
                                            {name === currentTeam.owner && <span className="sn-member-tag">Owner</span>}
                                            {isOwner && name !== currentTeam.owner && (
                                                <button
                                                    type="button"
                                                    className="sn-member-remove"
                                                    onClick={() => handleRemoveMember(name)}
                                                    aria-label={`Remove ${name}`}
                                                    title="Remove from team"
                                                >
                                                    &times;
                                                </button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}

                            {isOwner && (
                                <button type="button" className="sn-pop-action" onClick={handleDeleteTeam}>
                                    <span>Delete team</span>
                                </button>
                            )}
                        </>
                    )}
                </div>
            )}

            {isInviteOpen && currentTeam && (
                <InviteTeamMember onClose={() => setIsInviteOpen(false)} team={currentTeam} />
            )}
        </div>
    );
}

TeamSwitcher.propTypes = {
    team: PropTypes.object,
};