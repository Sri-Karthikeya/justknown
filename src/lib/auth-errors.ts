/** User-facing Firebase Auth error messages */

export function getGoogleAuthErrorMessage(err: { code?: string; message?: string }): string {
  switch (err.code) {
    case "auth/unauthorized-domain":
      return (
        "Google sign-in is not enabled for this site URL yet. " +
        "In Firebase Console → Authentication → Settings → Authorized domains, " +
        "add: justknown.vercel.app (and any other Vercel URL you use). " +
        "Changes can take 1–2 minutes."
      );
    case "auth/popup-blocked":
      return "Popup blocked — allow popups for this site in your browser settings.";
    case "auth/popup-closed-by-user":
      return "Login cancelled. Please try again.";
    case "auth/cancelled-popup-request":
      return "Another login is in progress. Please wait.";
    case "auth/legacy-user":
      return "This account is from the old ECET 2026 site. Please sign up fresh for JustKnown — it's free!";
    default:
      return err.message || "Google login failed. Try again.";
  }
}
