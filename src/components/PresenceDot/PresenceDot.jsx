import { useEffect, useState } from "react";
import { subscribeToUserPresence } from "../../services/users.service";
import "./PresenceDot.css";

export default function PresenceDot({ username }) {
    const [status, setStatus] = useState("offline");

    useEffect(() => {
        if (!username) {
            setStatus("offline");
            return;
        }

        const unsubscribe = subscribeToUserPresence(username, setStatus);

        return () => unsubscribe();
    }, [username]);

    return (
        <span
            className={`presence-dot ${status}`}
            title={status === "online" ? "Online" : "Offline"}
            aria-label={status === "online" ? "Online" : "Offline"}
        />
    );
}
