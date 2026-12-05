import React, { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import AuthScreen from "./src/AuthScreen";
import LobbyScreen from "./src/LobbyScreen";
import ChatScreen from "./src/ChatScreen";

const STORAGE_KEY = "wschat_session_v1";

export default function App() {
  const [session, setSession] = useState(null);
  const [activeRoom, setActiveRoom] = useState(null); // { roomName, title }
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setSession(JSON.parse(raw));
      })
      .finally(() => setBooting(false));
  }, []);

  const handleAuthSuccess = async (data) => {
    setSession(data);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  };

  const handleLogout = async () => {
    setActiveRoom(null);
    setSession(null);
    await AsyncStorage.removeItem(STORAGE_KEY);
  };

  if (booting) {
    return (
      <View style={{ flex: 1, backgroundColor: "#0f172a", justifyContent: "center" }}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  if (!session) {
    return <AuthScreen onAuthSuccess={handleAuthSuccess} />;
  }

  if (activeRoom) {
    return (
      <ChatScreen
        session={session}
        roomName={activeRoom.roomName}
        title={activeRoom.title}
        onBack={() => setActiveRoom(null)}
      />
    );
  }

  return (
    <LobbyScreen
      session={session}
      onOpenRoom={(roomName, title) => setActiveRoom({ roomName, title })}
      onLogout={handleLogout}
    />
  );
}
