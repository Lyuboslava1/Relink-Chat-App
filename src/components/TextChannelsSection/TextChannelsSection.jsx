import Channels from "../Channels/Channels";
import PropTypes from 'prop-types';
import './TextChannelsSection.css';

/**
 * Displays the list of text channels for the provided team.
 * It has no background of its own, so it blends into the side navigation.
 *
 * @component
 * @param {Object} props.team - The current team object.
 * @param {Function} props.onSelectChannel - Function to handle selecting a channel.
 */
export default function TextChannelsSection({ team, onSelectChannel }) {
    return (
        <div className="text-channels-section-card">
            <Channels team={team} onSelectChannel={onSelectChannel} />
        </div>
    );
}

TextChannelsSection.propTypes = {
    team: PropTypes.shape({
        name: PropTypes.string.isRequired,
        owner: PropTypes.string,
        id: PropTypes.string,
        createdOn: PropTypes.string,
        members: PropTypes.oneOfType([
            PropTypes.arrayOf(PropTypes.string),
            PropTypes.object,
        ]),
    }),
    onSelectChannel: PropTypes.func.isRequired,
};