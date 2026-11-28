 <p align="center">
  <img src="images/logo.png" alt="Relink logo" width="180">
</p>

<h1 align="center">
  💬 <a href="https://lyuboslava1.github.io/Relink-Chat-App/">Relink</a>
</h1>

<p align="center">
 A team communication app where you can create dedicated spaces for different topics, share messages, and use an AI assistant whenever you need a hand.
</p>

<p align="center">
  <img src="./images/landing-light.png" alt="Relink landing page, light theme" width="600">
</p>


## Features

- **Teams**: Create teams with members and easily switch between your teams.
- **Invitations**: Invite people to your team and accept or decline invitations.
- **Channels**: Create text channels inside each team, with channel information and member management.
- **Direct Messages**: Private chats with user search, unread message badges and live online/offline status indicators.
- **User Search**: Find users in the sidebar by username, email or team.
- **User Profiles & Blocking**: View user profiles, including avatars, online status, membership date, email and phone. Block or unblock users and see clear messages when messaging is not allowed.
- **Chat Windows**: Minimize chats to the bottom dock or expand them to full screen. Minimized chats display avatars, animated unread counters and support drag-and-drop reordering.
- **Rich Messaging**: Send emojis, images and GIFs, react to messages and forward messages.
- **AI Assistant**: Generate conversation summaries, get reply suggestions and rewrite messages in six different tones.
- **Notifications**: Receive alerts about new invitations and toast notifications confirming actions or reporting errors.
- **Account Settings**: Manage your profile picture, email, phone number and password.
- **Light & Dark Themes**: Switch between light and dark mode.

## Screenshots

### Teams & Channels

<p align="center">
  <img src="./images/create-team.png" alt="Create a team" width="500">
  <img src="./images/channel-chat.png" alt="Channel chat" width="500">
</p>

<p align="center">
  <img src="./images/channel-info.png" alt="Channel information" width="500">
  <img src="./images/home-light.png" alt="Home in light theme" width="500">
</p>

### Messaging

<p align="center">
  <img src="./images/direct-messages.png" alt="Direct messages" width="500">
  <img src="./images/gif-picker.png" alt="GIF picker" width="500">
</p>

<p align="center">
  <img src="./images/forward-message.png" alt="Forward message" width="500">
</p>

### Profiles & Blocking

<p align="center">
  <img src="./images/user-profile.png" alt="User profile with block toast" width="500">
  <img src="./images/blocked-user.png" alt="Chat with a user you blocked" width="500">
  <img src="./images/cannot-message.png" alt="Chat with a user who blocked you" width="500">
</p>

### AI Assistant

<p align="center">
  <img src="./images/ai-summary.png" alt="AI conversation summary" width="500">
  <img src="./images/ai-reply.png" alt="AI reply suggestions" width="500">
  <img src="./images/ai-rewrite.png" alt="AI message rewriting" width="500">
</p>

### Accounts & Themes

<p align="center">
  <img src="./images/register-light.png" alt="Registration page" width="500">
  <img src="./images/login-light.png" alt="Login page, light theme" width="500">
  <img src="./images/account-settings.png" alt="Account settings" width="500">
</p>

<p align="center">
  <img src="./images/login-dark.png" alt="Login page, dark theme" width="500">
  <img src="./images/home-dark.png" alt="Home page, dark theme" width="500">
</p>


## Tech Stack

- **Frontend:** React and Vite.
- **Icons:** Lucide React.
- **Prop Validation:** PropTypes for checking component props.
- **Notifications:** React Toastify for displaying notifications.
- **Code Quality:** ESLint.
- **Backend:** Firebase Authentication and Realtime Database for user accounts, live messaging, online status, and unread message counts.
- **AI Assistant:** A custom AI endpoint supporting message summaries, reply suggestions, and text rewriting.
- **GIF Integration:** GIPHY API for searching and sharing GIFs.


## How the AI Assistant Works

The built-in AI assistant helps users understand conversations and communicate more effectively.

1. The app collects conversation messages, including text and attachment markers, sorted by time.
2. It sends the messages to a dedicated AI endpoint together with the requested action type and the user's Firebase ID token.
3. The backend processes the request using Gemini AI.
4. The generated result is returned to the application.

Supported AI Actions

- **Summary:** Summarizes conversations, highlighting main topics, important information, decisions and unanswered questions.
- **Reply Suggestions:** Generates three natural and relevant reply suggestions based on the conversation.
- **Message Rewriting:** Rewrites messages in six different tones:
  -  Friendly
  -  Professional
  -  Short
  -  Formal
  -  Casual
  -  Empathetic

## Author

**Created by Lyuboslava Ivanova** 

💻 Frontend Developer

HTML • CSS • JavaScript • React# Relink-Chat-App
# Relink-Chat-App
