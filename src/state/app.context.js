import { createContext } from "react"

export const AppContext = createContext({
    user: null,
    userData: null, 
    invitations: null,
    setUser: () => {},
    setUserData: () => {},
    setInvitations: () => {},
    setAppState: () => {},
});