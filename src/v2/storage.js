import AsyncStorage from "@react-native-async-storage/async-storage";
import { openJournal } from "./journal";
export const load = () => openJournal(AsyncStorage);
