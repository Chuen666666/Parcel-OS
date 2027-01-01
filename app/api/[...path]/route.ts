import { handleApi } from "../../../server/api";

const dispatch = (request: Request) =>
  handleApi(request, {
    APP_ORIGIN: process.env.APP_ORIGIN || "http://localhost:3000",
    FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    GMAIL_CLIENT_ID: process.env.GMAIL_CLIENT_ID,
    GMAIL_CLIENT_SECRET: process.env.GMAIL_CLIENT_SECRET,
    GMAIL_TOKEN_KEY: process.env.GMAIL_TOKEN_KEY,
  });

export {
  dispatch as GET,
  dispatch as POST,
  dispatch as PUT,
  dispatch as PATCH,
  dispatch as DELETE,
};
