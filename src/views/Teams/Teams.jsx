import { useContext, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { AppContext } from "../../state/app.context";
import { getTeamsInfoById, getUserTeams } from "../../services/teams.service";
import CreateTeam from "../CreateTeam/CreateTeam";
import AllTeams from "../AllTeams/AllTeams";
import './Teams.css';
import 'react-toastify/dist/ReactToastify.css';

/**
 * The user's teams (a list of rows) with a "Create team" row that opens the CreateTeam popup.
 * Used inside the team menu at the top of the sidebar.
 *
 * @component
 * @param {function} [props.onSelected] - Called after the user picks a team.
 * @param {function} [props.onModalChange] - Called with true/false when the create popup opens/closes.
 */
export default function Teams({ onSelected, onModalChange }) {
    const [isPopupOpen, setIsPopupOpen] = useState(false);
    const { userData } = useContext(AppContext);
    const [teams, setTeams] = useState([]);

    useEffect(() => {
        let cancelled = false;

        const loadTeams = async () => {
            try {
                if (userData && userData.username) {
                    const allTeams = await getUserTeams(userData.username);
                    const listTeams = await getTeamsInfoById(allTeams);

                    
                    const validTeams = (listTeams || []).filter((team) => {
                        if (!team) return false;
                        const teamName = team.name || team.id || "";
                        const cleanName = String(teamName).trim().toLowerCase();

                        return (
                            cleanName !== "" &&
                            cleanName !== "unnamed" &&
                            cleanName !== "null" &&
                            cleanName !== "undefined"
                        );
                    });

                    if (!cancelled) setTeams(validTeams);
                }
            } catch (e) {
                console.error(`Error loading Teams: ${e}`);
            }
        };

        loadTeams();
        return () => { cancelled = true; };
    }, [userData]);

    useEffect(() => {
        if (onModalChange) onModalChange(isPopupOpen);
    }, [isPopupOpen, onModalChange]);

    const handleTeamCreated = (newTeam) => {
        setTeams((prevTeams) => [...prevTeams, newTeam]);
    };

    return (
        <div className="tms-root">
            <AllTeams
                teams={teams}
                onSelected={onSelected}
                onTeamDeleted={(teamId) =>
                    setTeams((prevTeams) => prevTeams.filter((t) => t.id !== teamId))
                }
            />

            <button type="button" onClick={() => setIsPopupOpen(true)} className="tms-create">
                <span className="tms-create-icon" aria-hidden="true">+</span>
                Create team
            </button>

            {isPopupOpen && (
                <CreateTeam onClose={() => setIsPopupOpen(false)} onTeamCreated={handleTeamCreated} />
            )}
        </div>
    );
}

Teams.propTypes = {
    onSelected: PropTypes.func,
    onModalChange: PropTypes.func,
};
