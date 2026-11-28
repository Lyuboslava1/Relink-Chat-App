import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import PropTypes from 'prop-types';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { capitalizeFirstLetter } from "../../services/channels.service";
import { deleteTeam } from "../../services/teams.service";
import { AppContext } from "../../state/app.context";
import './AllTeams.css';


const AVATAR_COLORS = ['#5865f2', '#3ba55d', '#faa61a', '#eb459e', '#ed4245', '#9b59b6', '#1abc9c'];

const colorFor = (name = '') => {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};


const readSelectedTeamId = () => {
    try {
        return JSON.parse(localStorage.getItem('selectedTeam'))?.id || null;
    } catch {
        return null;
    }
};

/**
 * List of the user's teams. Clicking a team selects it and opens /home.
 * The owner of a team gets a delete button on its row (shown on hover).
 *
 * @component
 * @param {Object[]} teams The list of teams available to display.
 * @param {function} [onTeamDeleted] Called with the team id after a team is deleted.
 *   Without it the page is reloaded to refresh the list.
 * @param {function} [onSelected] Called after a team was selected.
 * @returns {JSX.Element} The rendered component.
 */
export default function AllTeams({ teams, onTeamDeleted, onSelected }) {
    const navigate = useNavigate();
    const [selectedTeamId, setSelectedTeamId] = useState(readSelectedTeamId);
    const { userData } = useContext(AppContext);

    const navigatetoHome = (team) => {
        setSelectedTeamId(team.id);
        try {
            localStorage.setItem('selectedTeam', JSON.stringify(team));
        } catch (error) {
            toast.error(`Failed to save team to localStorage: ${error}`);
        }
        navigate("/home", { state: { selectedTeam: team } });
        if (onSelected) onSelected(team);
    };

    const handleDeleteTeam = async (teamId, teamName) => {
        const confirmDelete = window.confirm(`Are you sure you want to delete the team "${teamName}"? This action cannot be undone.`);

        if (confirmDelete) {
            try {
                await deleteTeam(teamId);
                toast.success("Team deleted successfully!");

                const wasSelected = selectedTeamId === teamId;
                if (wasSelected) {
                    localStorage.removeItem('selectedTeam');
                    sessionStorage.removeItem('selectedChat');
                }

                if (wasSelected || !onTeamDeleted) {
                    window.location.reload();
                } else {
                    onTeamDeleted(teamId);
                }
            } catch (error) {
                toast.error(`Failed to delete team: ${error.message}`);
            }
        }
    };

    const visibleTeams = teams?.filter(Boolean) || [];

    if (visibleTeams.length === 0) {
        return <p className="tl-empty">You are not in any team yet</p>;
    }

    return (
        <ul className="tl-list">
            {visibleTeams.map((t) => {
                const isOwner = userData?.username === t.owner;
                const isActive = selectedTeamId === t.id;
                const teamName = t?.name ? capitalizeFirstLetter(t.name) : "Unnamed Team";
                const firstLetter = teamName.charAt(0).toUpperCase();

                return (
                    <li key={t.id} className={`tl-item ${isActive ? 'is-active' : ''}`}>
                        <button
                            type="button"
                            onClick={() => navigatetoHome(t)}
                            aria-current={isActive ? 'true' : undefined}
                            className="tl-main"
                        >
                            <span
                                className="tl-avatar"
                                style={{ background: t?.imageUrl ? 'transparent' : colorFor(t?.name) }}
                            >
                                {t?.imageUrl ? (
                                    <img src={t.imageUrl} alt="" className="tl-avatar-img" />
                                ) : (
                                    firstLetter
                                )}
                            </span>
                            <span className="tl-name">{teamName}</span>
                            {isActive && (
                                <svg className="tl-check" width="14" height="14" viewBox="0 0 16 16" fill="none"
                                     stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M3 8.5l3.2 3.2L13 4.8" />
                                </svg>
                            )}
                        </button>


                        {isOwner && (
                            <button
                                type="button"
                                onClick={() => handleDeleteTeam(t.id, t.name)}
                                aria-label={`Delete ${t.name}`}
                                title="Delete team"
                                className="tl-delete"
                            >
                                &times;
                            </button>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}

AllTeams.propTypes = {
    teams: PropTypes.arrayOf(
        PropTypes.shape({
            id: PropTypes.string.isRequired,
            name: PropTypes.string.isRequired,
            owner: PropTypes.string,
            imageUrl: PropTypes.string
        })
    ).isRequired,
    onTeamDeleted: PropTypes.func,
    onSelected: PropTypes.func,
};
