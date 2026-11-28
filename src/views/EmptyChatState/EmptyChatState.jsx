import './EmptyChatState.css';
import logo from '../../assets/images/logo.png';

export default function EmptyChatState() {
    return (
        <div className="ecs-root">
            <img
                src={logo}
                alt="Relink Logo"
                className="ecs-logo"
            />

            <h2 className="ecs-title">
                Pick a channel to start talking
            </h2>

            <p className="ecs-text">
                Choose a channel from the list on the left, or press + to create a new one.
            </p>
        </div>
    );
}
