import { get, set, ref, query, equalTo, orderByChild, update, remove, startAt, endAt, limitToFirst, onValue, onDisconnect, serverTimestamp } from "firebase/database";
import { db, auth } from "../config/firebase-config";
import { updateProfile, updateEmail, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from "firebase/auth";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

/**
 * Searches for users by username.
 */
export const searchUsers = async (searchTerm) => {
    try {
        const usersRef = ref(db, "users");
        const snapshot = await get(usersRef);

        if (snapshot.exists()) {
            const users = [];
            const term = searchTerm.toLowerCase();

            snapshot.forEach((childSnapshot) => {
                const userData = childSnapshot.val();
                const username = userData.username ? userData.username.toLowerCase() : "";

                // Проверяваме дали потребителското име съдържа въведения текст
                if (username.includes(term)) {
                    users.push({
                        id: childSnapshot.key,
                        ...userData,
                    });
                }
            });

            return users;
        }

        return [];
    } catch (error) {
        toast.error(`Error fetching users: ${error.message}`);
        return [];
    }
}

/**
 * Updates account information in database.
 */
export const updateAccountInfoDB = async (username, updatedData) => {
    try {
        if (!username) {
            throw new Error("Username is missing.");
        }

        await update(
            ref(db, `users/${username}`),
            updatedData
        );

        return updatedData;
    } catch (error) {
        console.error("Error updating account:", error);
        throw error;
    }
};

/**
 * Reauthenticates the current user.
 */
export const reauthenticateUser = async (currentPassword) => {
    const user = auth.currentUser;

    if (!user || !user.email) {
        throw new Error("No authenticated user.");
    }

    const credential = EmailAuthProvider.credential(
        user.email,
        currentPassword
    );

    await reauthenticateWithCredential(user, credential);
};

/**
 * Updates user email.
 */
export const updateUserEmail = async (newEmail, currentPassword) => {
    try {
        const user = auth.currentUser;

        if (!user) {
            throw new Error("No authenticated user.");
        }

        await reauthenticateUser(currentPassword);
        await updateEmail(user, newEmail);

        return newEmail;
    } catch (error) {
        throw new Error(
            `Failed to update email: ${error.message}`
        );
    }
};

/**
 * Updates user phone number.
 */
export const updateUserPhoneNumber = async (username, phoneNumber) => {
    try {
        await update(ref(db, `users/${username}`), {
            phone: phoneNumber,
        });

        return phoneNumber;
    } catch (error) {
        throw new Error(
            `Failed to update phone: ${error.message}`
        );
    }
};

/**
 * Updates profile picture.
 */
export const updateProfilePicture = async (username, photoURL) => {
    try {
        await update(ref(db, `users/${username}`), {
            photoURL: photoURL,
        });

        return photoURL;
    } catch (error) {
        throw new Error(
            `Failed to update picture: ${error.message}`
        );
    }
};

/**
 * Updates user password.
 */
export const updateUserPassword = async (oldPassword, newPassword) => {
    try {
        const user = auth.currentUser;

        if (!user) {
            throw new Error("No authenticated user.");
        }

        await reauthenticateUser(oldPassword);
        await updatePassword(user, newPassword);

        return true;
    } catch (error) {
        throw new Error(
            `Failed to update password: ${error.message}`
        );
    }
};

/**
 * Retrieves user data by username.
 */
export const getUserByUsername = async (username) => {
    const snapshot = await get(
        ref(db, `users/${username}`)
    );

    return snapshot.exists() ? snapshot.val() : null;
};

/**
 * Retrieves user data by email.
 */
export const getUserByEmail = async (email) => {
    try {
        const snapshot = await get(
            query(
                ref(db, "users"),
                orderByChild("email"),
                equalTo(email)
            )
        );

        return snapshot.exists() ? snapshot.val() : null;
    } catch (error) {
        toast.error(
            `Error fetching user by email: ${error.message}`
        );

        throw new Error(error.message);
    }
};

/**
 * НОВО: Searches for users whose email starts with the given text (max 5 results).
 */
export const searchUsersByEmail = async (searchTerm) => {
    try {
        const snapshot = await get(
            query(
                ref(db, "users"),
                orderByChild("email"),
                startAt(searchTerm),
                endAt(searchTerm + "\uf8ff"),
                limitToFirst(5)
            )
        );

        return snapshot.exists() ? Object.values(snapshot.val()) : [];
    } catch (error) {
        toast.error(`Error searching users by email: ${error.message}`);
        return [];
    }
};

/**
 * Creates a new user in the database.
 */
export const createUserUsername = async (
    username,
    uid,
    email,
    phone
) => {
    const user = {
        username,
        uid,
        email,
        phone,
        createdOn: Date.now(),
    };

    await set(ref(db, `users/${username}`), user);
};

/**
 * Retrieves user data based on UID.
 */
export const getUserData = async (uid) => {
    const snapshot = await get(
        query(
            ref(db, "users"),
            orderByChild("uid"),
            equalTo(uid)
        )
    );

    return snapshot.exists() ? snapshot.val() : null;
};

/**
 * Adds a team to a user's list of teams.
 */
export const addUserTeam = async (teamId, username) => {
    if (!teamId || !username) {
        throw new Error("Team ID or username is missing.");
    }

    await update(ref(db), {
        [`users/${username}/teams/${teamId}`]: Date.now(),
    });
};

/**
 * Adds a channel to a user's list of channels.
 */
export const addUserChannel = async (channelId, username) => {
    await update(ref(db), {
        [`users/${username}/channels/${channelId}`]: true,
    });
};

/**
 * Retrieves the timestamp of a user in a specific channel.
 */
export const getUserTimestamp = async (channelId, username) => {
    const snapshot = await get(
        ref(db, `channels/${channelId}/members/${username}`)
    );

    return snapshot.exists() ? snapshot.val() : null;
};

/**
 * Updates the timestamp of a user in a specific channel.
 */
export const updateUserTimestamp = async (channelId, username) => {
    await update(ref(db), {
        [`channels/${channelId}/members/${username}`]: Date.now(),
    });
};

/**
 * Updates the ID of the last message sent by a user.
 */
export const lastSentMessage = async (
    username,
    channelId,
    messageId
) => {
    await update(ref(db), {
        [`users/${username}/channels/${channelId}/lastMessage`]:
            messageId,
    });
};

/**
 * Retrieves the ID of the last message sent by a user.
 */
export const getLastMessage = async (username, channelId) => {
    const snapshot = await get(
        ref(db, `users/${username}/channels/${channelId}/lastMessage`)
    );

    return snapshot.exists() ? snapshot.val() : null;
};

export const findTeamMembers = async (teamName, currentUsername) => {
    try {
        if (!teamName) return [];

        const cleanName = teamName.trim();

        // Желязна защита срещу безименни екипи
        if (
            !cleanName ||
            cleanName.toLowerCase() === "unnamed" ||
            cleanName.toLowerCase() === "null" ||
            cleanName.toLowerCase() === "undefined"
        ) {
            return [];
        }

        // Проверяваме дали екипите се пазят в общия възел "teams" или в самите потребители
        const teamRef = ref(db, `teams/${cleanName}/members`);
        const snapshot = await get(teamRef);

        if (snapshot.exists() && snapshot.val()) {
            return Object.keys(snapshot.val());
        }

        // Алтернативен вариант: ако структурата ви пази екипите в самите потребители (users -> username -> teams)
        const usersRef = ref(db, "users");
        const usersSnapshot = await get(usersRef);

        if (usersSnapshot.exists()) {
            const memberUsernames = [];
            usersSnapshot.forEach((childSnapshot) => {
                const userData = childSnapshot.val();
                const teams = userData.teams;

                if (teams && (teams[cleanName] || Object.keys(teams).includes(cleanName))) {
                    if (userData.username && userData.username !== currentUsername) {
                        memberUsernames.push(userData.username);
                    }
                }
            });
            return memberUsernames;
        }

        return [];
    } catch (error) {
        console.error("Error finding team members:", error);
        return [];
    }
};

export const blockUser = async (currentUsername, targetUsername) => {
    const blockRef = ref(db, `users/${currentUsername}/blocked/${targetUsername}`);
    await set(blockRef, true);
};

// Отблокиране на потребител
export const unblockUser = async (currentUsername, targetUsername) => {
    const blockRef = ref(db, `users/${currentUsername}/blocked/${targetUsername}`);
    await remove(blockRef);
};

// Проверка дали потребител е блокиран
export const checkIfBlocked = async (currentUsername, targetUsername) => {
    if (!currentUsername || !targetUsername) return false;
    const blockRef = ref(db, `users/${currentUsername}/blocked/${targetUsername}`);
    const snapshot = await get(blockRef);
    return snapshot.exists();
};

/**
 * Tracks the user's online status using Firebase Realtime Database.
 */
export const trackUserPresence = (username, onStatusChange) => {
    if (!username) return () => {};

    const connectedRef = ref(db, ".info/connected");
    const presenceRef = ref(db, `users/${username}/presence`);

    const unsubscribe = onValue(connectedRef, async (snapshot) => {
        if (snapshot.val() === false) {
            onStatusChange?.("offline");
            return;
        }

        try {
            await onDisconnect(presenceRef).set({
                state: "offline",
                lastChanged: serverTimestamp()
            });

            await set(presenceRef, {
                state: "online",
                lastChanged: serverTimestamp()
            });

            onStatusChange?.("online");
        } catch (error) {
            console.error("Presence error:", error);
            onStatusChange?.("offline");
        }
    });

    return unsubscribe;
};

/**
 * Sets the user's status to offline.
 */
export const setUserOffline = async (username) => {
    if (!username) return;

    await set(ref(db, `users/${username}/presence`), {
        state: "offline",
        lastChanged: serverTimestamp()
    });
};

export const subscribeToUserPresence = (username, callback) => {
    if (!username) {
        callback("offline");
        return () => {};
    }

    const presenceRef = ref(db, `users/${username}/presence/state`);

    return onValue(
        presenceRef,
        (snapshot) => {
            callback(snapshot.val() === "online" ? "online" : "offline");
        },
        (error) => {
            console.error("Presence subscription error:", error);
            callback("offline");
        }
    );
};

// Добавя или премахва реакция към съобщение.
export const toggleMessageReaction = async (messageId, emoji, username) => {
    const reactionRef = ref(
        db,
        `messages/${messageId}/reactions/${emoji}/${username}`
    );

    const snapshot = await get(reactionRef);

    if (snapshot.exists()) {
        await remove(reactionRef);
    } else {
        await set(reactionRef, true);
    }
};

// Препраща съобщение в друг чат, без да променя оригинала.
