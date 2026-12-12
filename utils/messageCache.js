import AsyncStorage from "@react-native-async-storage/async-storage";

const CACHE_PREFIX = "@wschat_messages_";
const WS_TOKEN_PREFIX = "ws_token_";
const MAX_CACHED_MESSAGES = 50;

function getRoomCacheKey(roomName, userKey = "default") {
  return `${CACHE_PREFIX}${userKey}_${roomName}`;
}

export async function loadCachedMessages(roomName, userKey) {
  try {
    const raw = await AsyncStorage.getItem(getRoomCacheKey(roomName, userKey));
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.warn("Failed to load cached messages:", err);
    return [];
  }
}

export async function saveCachedMessages(roomName, messages, userKey) {
  try {
    // Only persist actual chat messages (skip transient system notices)
    const chatOnly = messages
      .filter((m) => m.type === "chat")
      .slice(-MAX_CACHED_MESSAGES);
    await AsyncStorage.setItem(
      getRoomCacheKey(roomName, userKey),
      JSON.stringify(chatOnly)
    );
  } catch (err) {
    console.warn("Failed to save cached messages:", err);
  }
}

export async function clearUserCacheOnLogout() {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const cacheKeys = allKeys.filter(
      (key) =>
        key.startsWith(CACHE_PREFIX) || key.startsWith(WS_TOKEN_PREFIX)
    );
    if (cacheKeys.length > 0) {
      await AsyncStorage.multiRemove(cacheKeys);
    }
  } catch (err) {
    console.warn("Failed to clear user cache on logout:", err);
  }
}
