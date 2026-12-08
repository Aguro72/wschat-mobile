import AsyncStorage from "@react-native-async-storage/async-storage";

const CACHE_PREFIX = "@wschat_messages_";
const MAX_CACHED_MESSAGES = 50;

export async function loadCachedMessages(roomName) {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${roomName}`);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.warn("Failed to load cached messages:", err);
    return [];
  }
}

export async function saveCachedMessages(roomName, messages) {
  try {
    // Only persist actual chat messages (skip transient system notices)
    const chatOnly = messages
      .filter((m) => m.type === "chat")
      .slice(-MAX_CACHED_MESSAGES);
    await AsyncStorage.setItem(
      `${CACHE_PREFIX}${roomName}`,
      JSON.stringify(chatOnly)
    );
  } catch (err) {
    console.warn("Failed to save cached messages:", err);
  }
}
