import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions";
import { CustomFile } from "telegram/client/uploads";
import { Buffer } from "buffer";
window.GramJS = { TelegramClient, Api, StringSession, CustomFile, Buffer };
