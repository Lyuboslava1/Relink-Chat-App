
import {
    equalTo,
    get,
    orderByChild,
    push,
    query,
    ref,
    remove,
    update,
    set
} from "firebase/database";

import { db } from "../config/firebase-config";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

/**
 * Retrieves the names of members in a specific team.
 */
export const getTeamMembersNames = async (teamId) => {
    const snapshot = await get(
        ref(db, `teams/${teamId}/members`)
    );

    return snapshot.exists() ? snapshot.val() : {};
};

/**
 * Creates a new team and adds the specified member.
 */
export const createTeam = async (team, member) => {
    try {
        if (!team || !team.name || !member) {
            throw new Error("Invalid team data.");
        }

        const teamRef = push(ref(db, "teams"));
        const teamId = teamRef.key;

        const newTeam = {
            ...team,
            id: teamId,
            members: {
                [member]: Date.now(),
            },
        };

        await set(teamRef, newTeam);

        return teamId;
    } catch (error) {
        console.error("Error creating team:", error);
        throw error;
    }
};

/**
 * Retrieves a team by its name.
 */
export const getTeamByName = async (name) => {
    const snapshot = await get(
        query(
            ref(db, "teams"),
            orderByChild("name"),
            equalTo(name)
        )
    );

    if (!snapshot.exists()) {
        return false;
    }

    const val = snapshot.val();
    // Проверяваме дали наистина има запис с точно това име (заради case sensitivity)
    const exists = Object.values(val).some(team => team.name.toLowerCase() === name.toLowerCase());
    return exists;
};

/**
 * Retrieves the list of teams a user is part of.
 */
export const getUserTeams = async (username) => {
    const snapshot = await get(
        ref(db, `users/${username}/teams`)
    );

    return snapshot.exists()
        ? Object.keys(snapshot.val())
        : [];
};

/**
 * Retrieves detailed information for an array of team IDs.
 */
export const getTeamsInfoById = async (teams) => {
    try {
        if (!Array.isArray(teams) || teams.length === 0) {
            return [];
        }

        const promises = teams.map(async (id) => {
            const snapshot = await get(
                ref(db, `teams/${id}`)
            );

            return snapshot.exists() ? snapshot.val() : null;
        });

        const filteredTeams = await Promise.all(promises);

        return filteredTeams.filter(Boolean);
    } catch (error) {
        toast.error(
            `Error fetching team information: ${error.message}`
        );

        throw error;
    }
};

/**
 * Retrieves detailed information for a specific team.
 */
export const getTeamInfoById = async (teamId) => {
    const snapshot = await get(
        ref(db, `teams/${teamId}`)
    );

    return snapshot.exists() ? snapshot.val() : null;
};

/**
 * Adds a channel to a specific team.
 */
export const addChannelToTeam = async (teamID, channelID) => {
    try {
        await update(ref(db, `teams/${teamID}/channels`), {
            [channelID]: Date.now(),
        });
    } catch (error) {
        toast.error(
            `Error adding channel to team: ${error.message}`
        );

        throw error;
    }
};

/**
 * Adds a member to a specific team.
 */
export const addTeamMember = async (teamId, member) => {
    await update(ref(db), {
        [`teams/${teamId}/members/${member}`]: Date.now(),
    });
};

/**
 * Retrieves all channels associated with a team.
 */
export const getTeamChannels = async (teamId) => {
    const snapshot = await get(
        ref(db, `teams/${teamId}/channels`)
    );

    return snapshot.exists()
        ? Object.keys(snapshot.val())
        : [];
};

/**
 * Removes a user from a specific team.
 */
export const removeUserFromTeam = async (username, teamId) => {
    const channelIds = await getTeamChannels(teamId);

    // 1. Основното: човекът излиза от тийма и от чатовете му.
    const updates = { [`teams/${teamId}/members/${username}`]: null };
    channelIds.forEach((id) => {
        updates[`channels/${id}/members/${username}`] = null;
    });
    await update(ref(db), updates);

    // 2. Чистене на личните му списъци; не трябва да блокира премахването.
    try {
        const own = { [`users/${username}/teams/${teamId}`]: null };
        channelIds.forEach((id) => {
            own[`users/${username}/channels/${id}`] = null;
        });
        await update(ref(db), own);
    } catch (error) {
        console.error("Could not update the removed user's lists:", error);
    }
};

/**
 * Deletes a team.
 */
/**
 * Deletes a team together with its channels, their messages
 * and the team/channel references in every member's own lists.
 * Returns the ids of the deleted channels.
 */
export const deleteTeam = async (teamId) => {
    const teamSnap = await get(ref(db, `teams/${teamId}`));
    if (!teamSnap.exists()) return [];

    const team = teamSnap.val();
    const teamMembers = Object.keys(team.members || {});
    const channelIds = Object.keys(team.channels || {});

    // Everyone who has these channels in their lists
    const channelMemberSnaps = await Promise.all(
        channelIds.map((id) => get(ref(db, `channels/${id}/members`)))
    );
    const everyone = new Set(teamMembers);
    channelMemberSnaps.forEach((snap) =>
        Object.keys(snap.val() || {}).forEach((m) => everyone.add(m))
    );

    // 1. Main part: the team, its channels and their messages.
    const updates = { [`teams/${teamId}`]: null };
    channelIds.forEach((id) => {
        updates[`channels/${id}`] = null;
    });

    const messageSnaps = await Promise.all(
        channelIds.map((id) =>
            get(query(ref(db, "messages"), orderByChild("channelId"), equalTo(id)))
        )
    );
    messageSnaps.forEach((snap) => {
        if (snap.exists()) {
            Object.keys(snap.val()).forEach((key) => {
                updates[`messages/${key}`] = null;
            });
        }
    });

    await update(ref(db), updates);

    // 2. Cleanup of the users' own lists; must not fail the deletion.
    try {
        const own = {};
        everyone.forEach((member) => {
            own[`users/${member}/teams/${teamId}`] = null;
            channelIds.forEach((id) => {
                own[`users/${member}/channels/${id}`] = null;
            });
        });
        await update(ref(db), own);
    } catch (error) {
        console.error("Could not clean members' lists:", error);
    }

    return channelIds;
};

export const getTeams = async () => {
    const snapshot = await get(ref(db, "teams"));

    return snapshot.exists() ? Object.values(snapshot.val()) : [];
};