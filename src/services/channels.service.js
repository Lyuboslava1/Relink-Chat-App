import { get, push, ref, update, query, orderByChild, equalTo } from "firebase/database";
import { db } from "../config/firebase-config";
import { addUserChannel } from "./users.service";
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

/**
 * Creates a new channel in a single atomic write and adds the initial member.
 *
 * @async
 * @param {string} name - The name of the channel.
 * @param {string} owner - The owner of the channel.
 * @param {string} member - The initial member of the channel.
 * @param {string} teamID - The ID of the team to which the channel belongs.
 * @param {boolean} [isPrivate=false] - Private channels are visible only to their members.
 * @returns {Promise<string>} The ID of the newly created channel.
 * @throws Will throw an error if an argument is missing or the write fails.
 */
export const createChannel = async (name, owner, member, teamID, isPrivate = false) => {
    if (!name || !owner || !member || !teamID) {
        throw new Error("createChannel: name, owner, member and teamID are required.");
    }

    // push() without a value only generates a key; nothing is written yet.
    const id = push(ref(db, 'channels')).key;

    await update(ref(db), {
        [`channels/${id}`]: {
            id,
            name,
            owner,
            team: teamID,
            isPrivate,
            createdOn: new Date().toString(),
            members: { [member]: Date.now() },
        },
    });

    return id;
};

/**
 * Fetches the list of channel IDs a user belongs to.
 *
 * @async
 * @param {string} username - The username of the user.
 * @returns {Promise<string[]>} An array of channel IDs (empty if none).
 */
export const getUserChannels = async (username) => {
    const snapshot = await get(ref(db, `users/${username}/channels`));
    return Object.keys(snapshot.val() ?? {});
};

/**
 * Fetches the ids of the channels the user left (or was removed from).
 * These channels are hidden from that user.
 *
 * @async
 * @param {string} username - The username of the user.
 * @returns {Promise<string[]>} An array of channel IDs (empty if none).
 */
export const getLeftChannels = async (username) => {
    const snapshot = await get(ref(db, `users/${username}/leftChannels`));
    return Object.keys(snapshot.val() ?? {});
};

/**
 * Adds a user to an existing channel.
 * Also clears the "left" mark, so a channel the user left shows up again.
 * Errors are rethrown; the caller decides how to show them.
 *
 * @async
 * @param {string} channelId - The ID of the channel.
 * @param {string} username - The username of the user to add.
 * @returns {Promise<void>}
 */
export const addUserToChannel = async (channelId, username) => {
    await addUserChannel(channelId, username);
    await update(ref(db), {
        [`channels/${channelId}/members/${username}`]: Date.now(),
        [`users/${username}/leftChannels/${channelId}`]: null,
    });
};

/**
 * Deletes a channel by its ID and removes it from the team and all members.
 *
 * @async
 * @param {string} channelId - The ID of the channel to delete.
 * @param {string} teamID - The ID of the team to which the channel belongs.
 * @returns {Promise<void>}
 */
export const deleteChannelById = async (channelId, teamID) => {
    try {
        const channelSnapshot = await get(ref(db, `channels/${channelId}`));
        const channelData = channelSnapshot.val();

        if (!channelData) {
            throw new Error("Channel not found");
        }

        const members = channelData.members ? Object.keys(channelData.members) : [];

        // 1. Main part: the channel itself, its link to the team and its messages.
        const updates = {
            [`channels/${channelId}`]: null,
        };
        if (teamID) {
            updates[`teams/${teamID}/channels/${channelId}`] = null;
        }

        const messagesSnapshot = await get(
            query(ref(db, 'messages'), orderByChild('channelId'), equalTo(channelId))
        );
        if (messagesSnapshot.exists()) {
            Object.keys(messagesSnapshot.val()).forEach((key) => {
                updates[`messages/${key}`] = null;
            });
        }

        await update(ref(db), updates);

        // 2. Cleanup of the members' own lists; must not fail the whole deletion.
        try {
            const own = {};
            members.forEach((member) => {
                own[`users/${member}/channels/${channelId}`] = null;
            });
            await update(ref(db), own);
        } catch (error) {
            console.error("Could not clean members' channel lists:", error);
        }
    } catch (error) {
        toast.error(`Error deleting channel: ${error}`);
        throw error;
    }
};

/**
 * Fetches information about multiple channels by their IDs.
 *
 * @async
 * @param {string[]} channels - An array of channel IDs.
 * @returns {Promise<Object[]>} An array of channel objects.
 */
export const getChannelsInfoById = async (channels) => {
    try {
        const promises = channels.map(async (id) => {
            const snapshot = await get(ref(db, `channels/${id}`));
            return snapshot.val();
        });
        return await Promise.all(promises);
    } catch (error) {
        toast.error(`Error fetching channels information: ${error}`);
        throw error;
    }
};

/**
 * Fetches the list of members in a channel by its ID.
 *
 * @async
 * @param {string} channelId - The ID of the channel.
 * @returns {Promise<string[]>} An array of usernames.
 */
export const getChannelsMembersByID = async (channelId) => {
    try {
        const channelMembersSnapshot = await get(ref(db, `channels/${channelId}/members`));
        if (channelMembersSnapshot.exists()) {
            return Object.keys(channelMembersSnapshot.val());
        }
        toast.warn('No members found for this channel.');
        return [];
    } catch (error) {
        toast.error(`Error fetching channel members: ${error}`);
        throw error;
    }
};

/**
 * Lets the current user leave a channel. The channel is hidden from them afterwards.
 *
 * @async
 * @param {string} username - The username of the user who leaves.
 * @param {string} channelId - The ID of the channel.
 * @param {string} channelName - The name of the channel.
 * @returns {Promise<void>}
 */
export const leaveChannel = async (username, channelId, channelName) => {
    try {
        await update(ref(db), {
            [`channels/${channelId}/members/${username}`]: null,
            [`users/${username}/channels/${channelId}`]: null,
            [`users/${username}/leftChannels/${channelId}`]: true,
        });
        toast.warn(`You left the channel #${channelName}`);
    } catch (error) {
        toast.error(`Failed to leave the channel ${channelName}: ${error}`);
        throw error;
    }
};

/**
 * Removes another user from a channel (used by the channel owner).
 * Unlike leaveChannel it shows no toast; the caller reports the result.
 * The channel is hidden from the removed user afterwards.
 *
 * The important write (taking the user out of the channel) is separate from
 * the cleanup of the user's own lists, so a permission problem on the
 * second one cannot block the removal.
 *
 * @async
 * @param {string} username - The username of the user to remove.
 * @param {string} channelId - The ID of the channel.
 * @returns {Promise<void>}
 */
export const removeUserFromChannel = async (username, channelId) => {
    // The important part: take the user out of the channel itself.
    await update(ref(db), {
        [`channels/${channelId}/members/${username}`]: null,
    });

    // Cleanup of the removed user's own lists; must not block the removal.
    try {
        await update(ref(db), {
            [`users/${username}/channels/${channelId}`]: null,
            [`users/${username}/leftChannels/${channelId}`]: true,
        });
    } catch (error) {
        console.error("Could not update the removed user's lists:", error);
    }
};

/**
 * Searches for channels by name within a specific team.
 *
 * @async
 * @param {string} search - The search term for the channel name ('' returns all).
 * @param {string} teamId - The ID of the team to search channels within.
 * @returns {Promise<Object[]>} Channel objects that match the search term.
 */
export const getChannelByName = async (search, teamId) => {
    try {
        const snapshot = await get(query(ref(db, 'channels'), orderByChild('team'), equalTo(teamId)));
        if (!snapshot.exists()) return [];

        const term = (search || '').toLowerCase();
        return Object.values(snapshot.val()).filter(
            (ch) => ch?.name && ch.name.toLowerCase().includes(term)
        );
    } catch (error) {
        console.error("Error searching channels by name:", error);
        throw error;
    }
};

/**
 * Capitalizes the first letter of a string.
 *
 * @param {string} string - The string to capitalize.
 * @returns {string} The capitalized string, or '' for invalid input.
 */
export const capitalizeFirstLetter = (string) => {
    if (!string || typeof string !== 'string') {
        return '';
    }
    return string.charAt(0).toUpperCase() + string.slice(1);
};

/* ---------------------------------------------------------------------------
 * Direct messages
 * A direct chat is stored as a channel with a deterministic id, so the same
 * pair of users always gets the same chat and your existing Chat component
 * can open it like any other channel.
 * ------------------------------------------------------------------------- */

const DM_PREFIX = 'dm_';
const DM_SEPARATOR = '__';

/**
 * Builds the id of the direct chat between two users (same id in both directions).
 *
 * @param {string} a - First username.
 * @param {string} b - Second username.
 * @returns {string} The direct chat id, e.g. "dm_anna__boris".
 */
export const getDirectChatId = (a, b) => `${DM_PREFIX}${[a, b].sort().join(DM_SEPARATOR)}`;

/**
 * Starts a direct chat with another user, or reuses the existing one.
 * Nothing is overwritten if the chat already exists.
 *
 * @async
 * @param {string} me - The current user's username.
 * @param {string} other - The username of the person to chat with.
 * @returns {Promise<Object>} A channel-like object ready to be opened in Chat.
 */
export const startDirectChat = async (me, other) => {
    if (!me || !other) {
        throw new Error("startDirectChat: both usernames are required.");
    }
    if (me === other) {
        throw new Error("You cannot start a chat with yourself.");
    }

    const id = getDirectChatId(me, other);
    const snapshot = await get(ref(db, `channels/${id}`));

    if (!snapshot.exists()) {
        const now = Date.now();
        await update(ref(db), {
            [`channels/${id}`]: {
                id,
                name: [me, other].sort().join(' & '),
                owner: me,
                isDirect: true,
                createdOn: new Date().toString(),
                members: { [me]: now, [other]: now },
            },
            // Only on creation, so lastMessage data under these nodes is never overwritten.
            [`users/${me}/channels/${id}`]: true,
            [`users/${other}/channels/${id}`]: true,
        });
    } else {
        // The chat may have been removed from my list earlier: bring it back.
        // Only when missing, so existing per-chat data is never overwritten.
        const mine = await get(ref(db, `users/${me}/channels/${id}`));
        if (!mine.exists()) {
            await update(ref(db), { [`users/${me}/channels/${id}`]: true });
        }
    }

    return { id, name: other, isDirect: true, joined: true };
};

/**
 * Returns the other participant of a direct chat from its id.
 *
 * @param {string} chatId - A direct chat id such as "dm_anna__boris".
 * @param {string} me - The current user's username.
 * @returns {string|null} The other user's username, or null if the id is not a direct chat.
 */
export const getDirectChatPartner = (chatId, me) => {
    if (!chatId || !chatId.startsWith(DM_PREFIX)) return null;
    return chatId.slice(DM_PREFIX.length).split(DM_SEPARATOR).find((name) => name !== me) || null;
};

/**
 * Lists the usernames of everyone the user already has a direct chat with.
 *
 * @async
 * @param {string} username - The current user's username.
 * @returns {Promise<string[]>} Usernames of the other participants.
 */
export const getUserDirectChats = async (username) => {
    const ids = await getUserChannels(username);
    const directIds = ids.filter((id) => id.startsWith(DM_PREFIX));

    // Old test chats used another id format (no "__"). They are not real chats:
    // remove them from this user's list so they stop showing up as people.
    const legacyIds = directIds.filter((id) => !id.includes(DM_SEPARATOR));
    if (legacyIds.length > 0) {
        const updates = {};
        legacyIds.forEach((id) => { updates[`users/${username}/channels/${id}`] = null; });
        update(ref(db), updates).catch((error) => console.error("Legacy chat cleanup failed:", error));
    }

    const partners = directIds
        .filter((id) => id.includes(DM_SEPARATOR))
        .map((id) => getDirectChatPartner(id, username))
        .filter(Boolean);

    return [...new Set(partners)];
};

/**
 * Removes a direct chat from the current user's list only.
 * The chat itself, its messages and the other person's list are left untouched,
 * like leaving a chat. Opening the chat again (startDirectChat) brings it back.
 *
 * @async
 * @param {string} me - The current user's username.
 * @param {string} other - The other participant's username.
 * @returns {Promise<string>} The id of the removed chat.
 */
export const deleteDirectChat = async (me, other) => {
    if (!me || !other) {
        throw new Error("deleteDirectChat: both usernames are required.");
    }

    const id = getDirectChatId(me, other);
    await update(ref(db), {
        [`users/${me}/channels/${id}`]: null,
    });
    return id;
};